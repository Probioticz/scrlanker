import { sleep, uid } from '../util/text.js';

export const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_MODEL = 'moonshotai/kimi-k3.1-pro';

export class NimError extends Error {
    constructor(message, options = {}) {
        super(message);
        this.name = 'NimError';
        this.status = options.status || null;
        this.kind = options.kind || 'error';
        this.retryable = Boolean(options.retryable);
        this.details = options.details || null;
    }
}

export const normalizeBaseUrl = value => {
    let raw = String(value || '').trim();
    if (!raw) raw = DEFAULT_BASE_URL;
    raw = raw.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
    try {
        const url = new URL(raw);
        if (!url.pathname || url.pathname === '/') url.pathname = '/v1';
        return url.toString().replace(/\/$/, '');
    } catch (error) {
        return raw;
    }
};

export const chatUrl = baseUrl => `${normalizeBaseUrl(baseUrl)}/chat/completions`;
export const modelsUrl = baseUrl => `${normalizeBaseUrl(baseUrl)}/models`;

const errorMessageFromBody = body => {
    if (!body) return '';
    try {
        const parsed = JSON.parse(body);
        return parsed.error && (parsed.error.message || parsed.error) || parsed.message || '';
    } catch (error) {
        return String(body).slice(0, 500);
    }
};

const classifyStatus = (status, message) => {
    if (status === 401) return { kind: 'auth', retryable: false };
    if (status === 403) return { kind: 'forbidden', retryable: false };
    if (status === 404) return { kind: 'notfound', retryable: false };
    if (status === 429) return { kind: 'ratelimit', retryable: true };
    if (status === 408) return { kind: 'timeout', retryable: true };
    if (status >= 500) return { kind: 'server', retryable: true };
    if (status === 400 || status === 422) {
        if (/\btools?\b|\bfunction\b|\btool_choice\b/i.test(message)) return { kind: 'tools', retryable: false };
        return { kind: 'badrequest', retryable: false };
    }
    return { kind: 'error', retryable: false };
};

const friendlyError = (status, message, kind) => {
    const detail = message ? ` ${message}` : '';
    if (kind === 'auth') return `NVIDIA NIM rejected the API key (401).${detail}`;
    if (kind === 'forbidden') return `This NVIDIA NIM key cannot use that model (403).${detail}`;
    if (kind === 'notfound') return `NVIDIA NIM could not find that model or endpoint (404).${detail}`;
    if (kind === 'ratelimit') return `NVIDIA NIM is rate limiting this key (429).${detail}`;
    if (kind === 'tools') return `This model rejected tool calling.${detail}`;
    if (kind === 'server') return `NVIDIA NIM had a server error (${status}).${detail}`;
    if (kind === 'badrequest') return `NVIDIA NIM rejected the request (${status}).${detail}`;
    return `NVIDIA NIM request failed${status ? ` (${status})` : ''}.${detail}`;
};

const normalizeToolCall = (call, index = 0) => {
    const fn = call && call.function ? call.function : {};
    let args = fn.arguments;
    if (typeof args !== 'string') {
        try {
            args = JSON.stringify(args || {});
        } catch (error) {
            args = '{}';
        }
    }
    return {
        id: call && call.id || uid('call_'),
        type: 'function',
        function: {
            name: fn.name || call.name || '',
            arguments: args || '{}'
        },
        index: typeof call.index === 'number' ? call.index : index
    };
};

const applyChunk = (state, chunk) => {
    if (chunk && chunk.usage) state.usage = chunk.usage;
    if (!chunk || !Array.isArray(chunk.choices)) return;
    for (const choice of chunk.choices) {
        if (choice.finish_reason) state.finishReason = choice.finish_reason;
        const delta = choice.delta || choice.message || {};
        if (typeof delta.content === 'string') state.content += delta.content;
        if (typeof delta.reasoning_content === 'string') state.reasoning += delta.reasoning_content;
        const calls = delta.tool_calls || (choice.message && choice.message.tool_calls);
        if (Array.isArray(calls)) {
            for (const call of calls) {
                const index = typeof call.index === 'number' ? call.index : state.toolCalls.length;
                if (!state.toolCalls[index]) {
                    state.toolCalls[index] = {
                        id: '',
                        type: 'function',
                        function: { name: '', arguments: '' }
                    };
                }
                const target = state.toolCalls[index];
                if (call.id) target.id = call.id;
                if (call.function) {
                    if (call.function.name) target.function.name += call.function.name;
                    if (typeof call.function.arguments === 'string') {
                        target.function.arguments += call.function.arguments;
                    } else if (call.function.arguments && typeof call.function.arguments === 'object') {
                        target.function.arguments += JSON.stringify(call.function.arguments);
                    }
                }
            }
        }
    }
};

const parseSse = async (response, onDelta) => {
    const state = {
        content: '',
        reasoning: '',
        toolCalls: [],
        finishReason: null,
        usage: null
    };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let dataLines = [];
    let done = false;

    const processEvent = () => {
        if (!dataLines.length) return;
        const data = dataLines.join('\n').trim();
        dataLines = [];
        if (!data || data === '[DONE]') {
            if (data === '[DONE]') done = true;
            return;
        }
        let parsed;
        try {
            parsed = JSON.parse(data);
        } catch (error) {
            return;
        }
        const before = state.content.length;
        applyChunk(state, parsed);
        if (onDelta && state.content.length > before) {
            onDelta(state.content.slice(before));
        }
    };

    while (!done) {
        const read = await reader.read();
        if (read.done) break;
        buffer += decoder.decode(read.value, { stream: true });
        let newline;
        while ((newline = buffer.indexOf('\n')) !== -1) {
            let line = buffer.slice(0, newline);
            buffer = buffer.slice(newline + 1);
            if (line.endsWith('\r')) line = line.slice(0, -1);
            if (line === '') {
                processEvent();
            } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).replace(/^ /, ''));
            }
        }
    }
    buffer += decoder.decode();
    if (buffer) {
        const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
        if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
    }
    processEvent();

    state.toolCalls = state.toolCalls.filter(Boolean).map((call, index) => normalizeToolCall(call, index));
    return state;
};

const parseJsonResponse = async response => {
    let json;
    try {
        json = await response.json();
    } catch (error) {
        throw new NimError('NVIDIA NIM returned a response that was not JSON.', { kind: 'protocol' });
    }
    const state = {
        content: '',
        reasoning: '',
        toolCalls: [],
        finishReason: null,
        usage: json.usage || null
    };
    const choice = json.choices && json.choices[0];
    if (choice) {
        state.finishReason = choice.finish_reason || null;
        const message = choice.message || {};
        state.content = typeof message.content === 'string' ? message.content : '';
        state.reasoning = typeof message.reasoning_content === 'string' ? message.reasoning_content : '';
        if (Array.isArray(message.tool_calls)) {
            state.toolCalls = message.tool_calls.map((call, index) => normalizeToolCall(call, index));
        }
    }
    return state;
};

export class NimClient {
    constructor(options = {}) {
        this.baseUrl = normalizeBaseUrl(options.baseUrl);
        this.apiKey = options.apiKey || '';
        this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
        this.maxRetries = typeof options.maxRetries === 'number' ? options.maxRetries : 2;
        this.models = [];
    }

    configure({ baseUrl, apiKey }) {
        if (typeof baseUrl !== 'undefined') this.baseUrl = normalizeBaseUrl(baseUrl);
        if (typeof apiKey !== 'undefined') this.apiKey = apiKey;
    }

    headers(stream = false) {
        const headers = {
            'Content-Type': 'application/json'
        };
        if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
        if (stream) headers.Accept = 'text/event-stream';
        return headers;
    }

    async request(url, options, retryOptions = {}) {
        if (!this.fetchImpl) throw new NimError('This browser has no fetch available.', { kind: 'network' });
        const attempts = typeof retryOptions.attempts === 'number' ? retryOptions.attempts : this.maxRetries + 1;
        let lastError = null;

        for (let attempt = 0; attempt < attempts; attempt++) {
            if (options.signal && options.signal.aborted) {
                throw new NimError('The run was stopped.', { kind: 'aborted' });
            }
            let response;
            try {
                response = await this.fetchImpl(url, options);
            } catch (error) {
                if (error && (error.name === 'AbortError' || options.signal && options.signal.aborted)) {
                    throw new NimError('The run was stopped.', { kind: 'aborted' });
                }
                lastError = new NimError(
                    'Could not reach NVIDIA NIM. Check your internet connection, the base URL, and whether the browser blocked the request.',
                    { kind: 'network', retryable: true, details: error && error.message }
                );
                if (attempt < attempts - 1) {
                    await sleep(700 * Math.pow(2, attempt) + Math.random() * 300);
                    continue;
                }
                throw lastError;
            }

            if (response.ok) return response;

            const body = await response.text().catch(() => '');
            const message = errorMessageFromBody(body);
            const classification = classifyStatus(response.status, message);
            const error = new NimError(friendlyError(response.status, message, classification.kind), {
                status: response.status,
                kind: classification.kind,
                retryable: classification.retryable,
                details: message
            });
            if (classification.retryable && attempt < attempts - 1) {
                lastError = error;
                await sleep(900 * Math.pow(2, attempt) + Math.random() * 400);
                continue;
            }
            throw error;
        }
        throw lastError || new NimError('NVIDIA NIM request failed.', { kind: 'error' });
    }

    async listModels({ signal } = {}) {
        if (!this.apiKey) {
            throw new NimError('Add an NVIDIA NIM API key first.', { kind: 'auth' });
        }
        const response = await this.request(modelsUrl(this.baseUrl), {
            method: 'GET',
            headers: this.headers(false),
            signal
        }, { attempts: 2 });
        let json;
        try {
            json = await response.json();
        } catch (error) {
            throw new NimError('NVIDIA NIM returned an invalid model list.', { kind: 'protocol' });
        }
        const data = Array.isArray(json.data) ? json.data : Array.isArray(json) ? json : [];
        this.models = data
            .filter(item => item && item.id)
            .map(item => ({
                id: item.id,
                contextWindow: item.context_window || item.contextWindow || null,
                supportsTools: Boolean(item.supports_tools || item.supportsTools),
                supportsStructuredOutput: Boolean(item.supports_structured_output || item.supportsStructuredOutput),
                supportsThinking: Boolean(item.supports_thinking || item.supportsThinking),
                modelType: item.model_type || item.modelType || null,
                ownedBy: item.owned_by || item.ownedBy || null
            }))
            .sort((a, b) => {
                if (a.supportsTools !== b.supportsTools) return a.supportsTools ? -1 : 1;
                return a.id.localeCompare(b.id);
            });
        return this.models;
    }

    modelInfo(model) {
        return this.models.find(item => item.id === model) || null;
    }

    async chat(options = {}) {
        if (!this.apiKey) throw new NimError('Add an NVIDIA NIM API key first.', { kind: 'auth' });
        const {
            model,
            messages,
            tools,
            toolChoice,
            temperature = 0.2,
            maxTokens = 4096,
            signal,
            stream = true,
            onDelta
        } = options;
        if (!model) throw new NimError('Choose a model first.', { kind: 'badrequest' });
        if (!Array.isArray(messages) || !messages.length) {
            throw new NimError('The conversation is empty.', { kind: 'badrequest' });
        }

        const body = {
            model,
            messages,
            temperature,
            max_tokens: maxTokens,
            stream: Boolean(stream)
        };
        if (Array.isArray(tools) && tools.length) {
            body.tools = tools;
            body.tool_choice = toolChoice || 'auto';
        }

        const response = await this.request(chatUrl(this.baseUrl), {
            method: 'POST',
            headers: this.headers(Boolean(stream)),
            body: JSON.stringify(body),
            signal
        });

        const contentType = String(response.headers && response.headers.get('content-type') || '').toLowerCase();
        const isSse = Boolean(stream && response.body && (contentType.includes('text/event-stream') || contentType.includes('stream')));
        if (!isSse) return parseJsonResponse(response);
        try {
            return await parseSse(response, onDelta);
        } catch (error) {
            if (error instanceof NimError) throw error;
            throw new NimError('NVIDIA NIM sent a stream that could not be read.', {
                kind: 'protocol',
                details: error && error.message
            });
        }
    }
}
