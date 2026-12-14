import { parseTextToolCall, trimMessages } from './history.js';
import { buildSystemPrompt } from './prompt.js';
import { NimError } from './nim.js';
import { truncate, uid } from '../util/text.js';

const TOOL_RESULT_LIMIT = 40000;

const emptyUsage = () => ({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 });

export class AgentSession {
    constructor({ client, registry, bridge, settings, onEvent }) {
        this.client = client;
        this.registry = registry;
        this.bridge = bridge;
        this.settings = settings;
        this.onEvent = onEvent || (() => {});
        this.messages = [];
        this.busy = false;
        this.controller = null;
        this.lastReply = '';
        this.lastError = null;
        this.textMode = false;
        this.modelInfo = null;
        this.modelInfoLoadedFor = null;
        this.usage = emptyUsage();
    }

    emit(event) {
        try {
            this.onEvent(event);
        } catch (error) {
            // UI listeners must never break the agent loop.
        }
    }

    updateSettings(settings) {
        this.settings = settings;
        this.client.configure({ baseUrl: settings.baseUrl, apiKey: settings.apiKey });
        if (this.modelInfoLoadedFor !== settings.model) {
            this.modelInfo = null;
            this.modelInfoLoadedFor = null;
        }
    }

    async ensureModelInfo() {
        if (this.modelInfoLoadedFor === this.settings.model) return this.modelInfo;
        this.modelInfoLoadedFor = this.settings.model;
        try {
            const models = await this.client.listModels();
            this.modelInfo = models.find(model => model.id === this.settings.model) || null;
            this.emit({ type: 'models', models });
        } catch (error) {
            this.modelInfo = null;
        }
        return this.modelInfo;
    }

    useNativeTools() {
        if (this.textMode) return false;
        if (this.settings.toolMode === 'native') return true;
        if (this.settings.toolMode === 'text') return false;
        if (this.modelInfo && this.modelInfo.supportsTools === false) return false;
        return true;
    }

    addUsage(usage) {
        if (!usage || typeof usage !== 'object') return;
        for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens']) {
            if (typeof usage[key] === 'number') this.usage[key] += usage[key];
        }
        this.emit({ type: 'usage', usage: { ...this.usage }, last: usage });
    }

    async executeTool(toolCall, step, signal, mode) {
        const name = toolCall.function.name;
        let args;
        try {
            args = JSON.parse(toolCall.function.arguments || '{}');
        } catch (error) {
            args = null;
        }
        this.emit({ type: 'tool_start', tool: { id: toolCall.id, name, args }, step, mode });
        let result;
        if (!args) {
            result = {
                ok: false,
                error: 'Tool arguments were not valid JSON. Call the tool again with a JSON object.'
            };
        } else {
            result = await this.registry.call(name, args, {
                bridge: this.bridge,
                vm: this.bridge.vm,
                signal
            });
        }
        this.emit({ type: 'tool_end', tool: { id: toolCall.id, name, args }, result, step, mode });
        return result;
    }

    async run(prompt) {
        if (this.busy) throw new Error('The agent is already running. Stop it before sending another message.');
        const text = String(prompt || '').trim();
        if (!text) throw new Error('Type a request first.');
        if (!this.settings.apiKey) {
            const error = new NimError('Add an NVIDIA NIM API key in Settings first.', { kind: 'auth' });
            this.lastError = error;
            this.emit({ type: 'error', error: { message: error.message, kind: error.kind } });
            throw error;
        }

        this.busy = true;
        this.lastError = null;
        this.controller = new AbortController();
        const signal = this.controller.signal;
        this.emit({ type: 'state', busy: true });
        this.messages.push({ role: 'user', content: text });
        this.emit({ type: 'user', text });

        let finalText = '';
        let stopped = false;
        let steps = 0;
        let useNative = this.useNativeTools();
        let streamed = '';

        try {
            await this.ensureModelInfo();
            useNative = this.useNativeTools();
            if (!useNative && this.settings.toolMode === 'auto') {
                this.emit({
                    type: 'notice',
                    text: 'This model does not advertise tool calling. Using the JSON tool protocol.'
                });
            }

            const maxSteps = Math.max(1, Math.min(60, Number(this.settings.maxSteps) || 24));
            for (; steps < maxSteps; steps++) {
                const system = buildSystemPrompt({
                    toolMode: useNative ? 'native' : 'text',
                    toolCatalog: useNative ? '' : this.registry.catalog(),
                    model: this.settings.model
                });
                const tools = useNative ? this.registry.specs() : undefined;
                const trimmed = trimMessages(
                    [{ role: 'system', content: system }, ...this.messages],
                    {
                        contextWindow: this.modelInfo && this.modelInfo.contextWindow || 32768,
                        maxTokens: this.settings.maxTokens,
                        overheadChars: tools ? JSON.stringify(tools).length : 0
                    }
                );
                if (trimmed.dropped) {
                    this.emit({
                        type: 'notice',
                        text: `Trimmed ${trimmed.dropped} older turn(s) to fit the model context.`
                    });
                }

                streamed = '';
                let result;
                try {
                    result = await this.client.chat({
                        model: this.settings.model,
                        messages: trimmed.messages,
                        tools,
                        temperature: this.settings.temperature,
                        maxTokens: this.settings.maxTokens,
                        signal,
                        stream: true,
                        onDelta: delta => {
                            streamed += delta;
                            this.emit({ type: 'assistant_delta', text: delta });
                        }
                    });
                } catch (error) {
                    if (error && error.kind === 'aborted') {
                        stopped = true;
                        break;
                    }
                    if (useNative && this.settings.toolMode === 'auto' && error && error.kind === 'tools') {
                        this.textMode = true;
                        useNative = false;
                        steps--;
                        this.emit({
                            type: 'notice',
                            text: 'The model rejected native tool calling. Switching to the JSON tool protocol.'
                        });
                        continue;
                    }
                    throw error;
                }

                this.addUsage(result.usage);
                if (!streamed && result.content) {
                    this.emit({ type: 'assistant_delta', text: result.content });
                    streamed = result.content;
                }

                if (useNative && result.toolCalls && result.toolCalls.length) {
                    this.emit({ type: 'assistant_end', text: result.content || '' });
                    this.messages.push({
                        role: 'assistant',
                        content: result.content || '',
                        tool_calls: result.toolCalls.map(call => ({
                            id: call.id,
                            type: 'function',
                            function: {
                                name: call.function.name,
                                arguments: call.function.arguments
                            }
                        }))
                    });
                    for (const call of result.toolCalls) {
                        if (signal.aborted) {
                            stopped = true;
                            break;
                        }
                        const output = await this.executeTool(call, steps, signal, 'native');
                        this.messages.push({
                            role: 'tool',
                            tool_call_id: call.id,
                            name: call.function.name,
                            content: truncate(JSON.stringify(output), TOOL_RESULT_LIMIT, 'tool result shortened')
                        });
                    }
                    if (stopped) break;
                    continue;
                }

                if (!useNative) {
                    const parsed = parseTextToolCall(result.content);
                    if (parsed && parsed.tool) {
                        this.emit({ type: 'assistant_end', text: result.content });
                        this.messages.push({ role: 'assistant', content: result.content });
                        const call = {
                            id: uid('call_'),
                            type: 'function',
                            function: {
                                name: parsed.tool,
                                arguments: JSON.stringify(parsed.args || {})
                            }
                        };
                        const output = await this.executeTool(call, steps, signal, 'text');
                        this.messages.push({
                            role: 'user',
                            content: `TOOL RESULT for ${parsed.tool}:\n` +
                                `${truncate(JSON.stringify(output), TOOL_RESULT_LIMIT, 'tool result shortened')}\n\n` +
                                'Continue. Call another tool if needed, or give the final answer without a JSON tool block.'
                        });
                        continue;
                    }
                    finalText = parsed && parsed.final ? parsed.final : result.content || '';
                } else {
                    finalText = result.content || '';
                }

                this.emit({ type: 'assistant_end', text: finalText });
                this.messages.push({ role: 'assistant', content: finalText });
                this.lastReply = finalText;
                this.emit({ type: 'final', text: finalText });
                break;
            }

            if (!stopped && !finalText && steps >= Math.max(1, Math.min(60, Number(this.settings.maxSteps) || 24))) {
                this.emit({
                    type: 'notice',
                    text: 'The step limit was reached. Asking the model for a summary without more tools.'
                });
                const system = buildSystemPrompt({
                    toolMode: useNative ? 'native' : 'text',
                    toolCatalog: '',
                    model: this.settings.model
                });
                const trimmed = trimMessages(
                    [
                        { role: 'system', content: system },
                        ...this.messages,
                        {
                            role: 'user',
                            content: 'You have reached the step limit. Do not call tools. ' +
                                'Summarize what you changed, any errors that remain, and what the user should test.'
                        }
                    ],
                    {
                        contextWindow: this.modelInfo && this.modelInfo.contextWindow || 32768,
                        maxTokens: this.settings.maxTokens
                    }
                );
                const result = await this.client.chat({
                    model: this.settings.model,
                    messages: trimmed.messages,
                    temperature: this.settings.temperature,
                    maxTokens: this.settings.maxTokens,
                    signal,
                    stream: true,
                    onDelta: delta => this.emit({ type: 'assistant_delta', text: delta })
                });
                this.addUsage(result.usage);
                finalText = result.content || '';
                this.emit({ type: 'assistant_end', text: finalText });
                this.messages.push({ role: 'assistant', content: finalText });
                this.lastReply = finalText;
                this.emit({ type: 'final', text: finalText });
            }

            if (stopped) this.emit({ type: 'notice', text: 'Stopped.' });
            this.emit({
                type: 'done',
                text: finalText,
                stopped,
                steps: steps + 1,
                usage: { ...this.usage }
            });
        } catch (error) {
            const normalized = error instanceof NimError
                ? error
                : new NimError((error && error.message) || String(error), { kind: 'error' });
            this.lastError = normalized;
            this.emit({
                type: 'error',
                error: {
                    message: normalized.message,
                    kind: normalized.kind,
                    status: normalized.status
                }
            });
            this.emit({ type: 'done', text: '', stopped: false, error: true, steps: steps + 1 });
        } finally {
            this.busy = false;
            this.controller = null;
            this.emit({ type: 'state', busy: false });
        }
    }

    stop() {
        if (this.controller) this.controller.abort();
    }

    clear() {
        if (this.busy) this.stop();
        this.messages = [];
        this.lastReply = '';
        this.lastError = null;
        this.textMode = false;
        this.usage = emptyUsage();
        this.emit({ type: 'clear' });
        this.emit({ type: 'usage', usage: { ...this.usage } });
    }

    status() {
        return {
            busy: this.busy,
            model: this.settings.model,
            textMode: this.textMode,
            messageCount: this.messages.length,
            usage: { ...this.usage },
            lastReply: this.lastReply,
            lastError: this.lastError ? this.lastError.message : null
        };
    }
}
