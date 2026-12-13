import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentSession } from '../src/agent/agent.js';
import { NimError } from '../src/agent/nim.js';
import { ProjectBridge } from '../src/bridge.js';
import { createTools } from '../src/tools/index.js';
import { ToolRegistry } from '../src/tools/registry.js';
import { FakeVM } from './helpers/fake-vm.js';

const settings = overrides => ({
    apiKey: 'nvapi-test',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    model: 'test/model',
    temperature: 0.2,
    maxTokens: 1024,
    maxSteps: 8,
    toolMode: 'auto',
    ...overrides
});

class MockClient {
    constructor(script, models = []) {
        this.script = script.slice();
        this.models = models;
        this.calls = [];
    }

    configure() {}

    async listModels() {
        return this.models;
    }

    async chat(options) {
        this.calls.push(options);
        const next = this.script.shift();
        if (!next) throw new Error('No scripted response left');
        if (typeof next === 'function') return next(options);
        if (next instanceof Error) throw next;
        if (next.content && options.onDelta) options.onDelta(next.content);
        return {
            content: '',
            reasoning: '',
            toolCalls: [],
            finishReason: 'stop',
            usage: { total_tokens: 10 },
            ...next
        };
    }
}

const build = (client, overrides = {}) => {
    const vm = new FakeVM();
    const bridge = new ProjectBridge(vm, { confirmHandler: async () => true });
    const registry = new ToolRegistry(createTools());
    const events = [];
    const session = new AgentSession({
        client,
        registry,
        bridge,
        settings: settings(overrides),
        onEvent: event => events.push(event)
    });
    return { vm, bridge, registry, events, session };
};

const readCall = (id = 'call_1') => ({
    id,
    type: 'function',
    function: {
        name: 'read_target_scripts',
        arguments: JSON.stringify({ target: 'Sprite1' })
    }
});

test('runs a native tool call and finishes', async () => {
    const client = new MockClient([
        { toolCalls: [readCall()], content: '' },
        { content: 'I read the sprite.' }
    ]);
    const { session, events } = build(client);
    await session.run('Look at Sprite1');

    assert.equal(session.lastReply, 'I read the sprite.');
    assert.ok(events.some(event => event.type === 'tool_start' && event.tool.name === 'read_target_scripts'));
    assert.ok(events.some(event => event.type === 'tool_end' && event.result.ok === true));
    assert.ok(events.some(event => event.type === 'final' && event.text === 'I read the sprite.'));
    assert.equal(client.calls[0].tools.length > 0, true);
    assert.equal(client.calls[0].messages[0].role, 'system');

    const roles = session.messages.map(message => message.role);
    assert.deepEqual(roles, ['user', 'assistant', 'tool', 'assistant']);
    assert.equal(session.messages[2].tool_call_id, 'call_1');
});

test('uses the JSON tool protocol when native tools are off', async () => {
    const toolBlock = '```json\n{"tool":"read_target_scripts","args":{"target":"Sprite1"}}\n```';
    const client = new MockClient([
        { content: toolBlock },
        { content: 'All set.' }
    ]);
    const { session, events } = build(client, { toolMode: 'text' });
    await session.run('Look at Sprite1');

    assert.equal(session.lastReply, 'All set.');
    assert.equal(client.calls[0].tools, undefined);
    assert.ok(events.some(event => event.type === 'tool_start' && event.mode === 'text'));
    assert.ok(session.messages.some(message =>
        message.role === 'user' && message.content.startsWith('TOOL RESULT for read_target_scripts')
    ));
    assert.match(client.calls[0].messages[0].content, /TOOL PROTOCOL/);
});

test('switches from native tools to the text protocol when the model rejects tools', async () => {
    const client = new MockClient([
        new NimError('tools are not supported', { kind: 'tools' }),
        { content: 'Fallback worked.' }
    ]);
    const { session, events } = build(client, { toolMode: 'auto' });
    await session.run('Do something');

    assert.equal(session.lastReply, 'Fallback worked.');
    assert.equal(session.textMode, true);
    assert.equal(client.calls.length, 2);
    assert.ok(events.some(event => event.type === 'notice' && /JSON tool protocol/.test(event.text)));
});

test('stops a run when the user presses stop', async () => {
    const client = new MockClient([
        options => new Promise((resolve, reject) => {
            const timer = setTimeout(() => resolve({ content: 'late' }), 1000);
            options.signal.addEventListener('abort', () => {
                clearTimeout(timer);
                reject(new NimError('stopped', { kind: 'aborted' }));
            });
        })
    ]);
    const { session, events } = build(client);
    const running = session.run('Take your time');
    setTimeout(() => session.stop(), 10);
    await running;

    assert.equal(session.busy, false);
    assert.ok(events.some(event => event.type === 'done' && event.stopped === true));
});

test('reports an authentication error without throwing out of run', async () => {
    const client = new MockClient([
        new NimError('NVIDIA NIM rejected the API key (401).', { kind: 'auth', status: 401 })
    ]);
    const { session, events } = build(client);
    await session.run('Hello');

    assert.ok(events.some(event => event.type === 'error' && event.error.kind === 'auth'));
    assert.ok(events.some(event => event.type === 'done' && event.error === true));
    assert.equal(session.lastError.kind, 'auth');
});

test('asks for a summary after the step limit', async () => {
    const client = new MockClient([
        { toolCalls: [readCall()], content: '' },
        { content: 'Summary of changes.' }
    ]);
    const { session, events } = build(client, { maxSteps: 1 });
    await session.run('Look at Sprite1');

    assert.equal(session.lastReply, 'Summary of changes.');
    assert.ok(events.some(event => event.type === 'notice' && /step limit/.test(event.text)));
    assert.equal(client.calls.length, 2);
    assert.equal(client.calls[1].tools, undefined);
});

test('accumulates token usage', async () => {
    const client = new MockClient([
        { content: 'One', usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 } },
        { content: 'Two', usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 } }
    ]);
    const { session } = build(client);
    await session.run('First');
    await session.run('Second');
    assert.deepEqual(session.usage, { prompt_tokens: 9, completion_tokens: 5, total_tokens: 14 });
});
