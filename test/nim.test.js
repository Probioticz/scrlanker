import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_BASE_URL,
    NimClient,
    NimError,
    chatUrl,
    modelsUrl,
    normalizeBaseUrl
} from '../src/agent/nim.js';

const sseResponse = chunks => new Response(new ReadableStream({
    start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
    }
}), {
    status: 200,
    headers: { 'content-type': 'text/event-stream' }
});

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
});

test('normalizes base URLs and builds endpoint URLs', () => {
    assert.equal(normalizeBaseUrl(''), DEFAULT_BASE_URL);
    assert.equal(normalizeBaseUrl('https://integrate.api.nvidia.com'), 'https://integrate.api.nvidia.com/v1');
    assert.equal(normalizeBaseUrl('https://integrate.api.nvidia.com/v1/'), 'https://integrate.api.nvidia.com/v1');
    assert.equal(
        normalizeBaseUrl('https://integrate.api.nvidia.com/v1/chat/completions'),
        'https://integrate.api.nvidia.com/v1'
    );
    assert.equal(normalizeBaseUrl('http://localhost:12000'), 'http://localhost:12000/v1');
    assert.equal(chatUrl('http://localhost:12000/v1'), 'http://localhost:12000/v1/chat/completions');
    assert.equal(modelsUrl('http://localhost:12000/v1'), 'http://localhost:12000/v1/models');
});

test('parses a streaming chat completion and accumulates tool calls', async () => {
    const client = new NimClient({
        apiKey: 'nvapi-test',
        fetchImpl: async () => sseResponse([
            'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"lo","tool_calls":[{"index":0,"id":"call_1","function":{"name":"read_target_scripts","arguments":"{\\"target\\":"}}]}}]}\n\n',
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"Sprite1\\"}"}}]},"finish_reason":"tool_calls"}],"usage":{"total_tokens":7}}\n\n',
            'data: [DONE]\n\n'
        ])
    });
    const deltas = [];
    const result = await client.chat({
        model: 'test/model',
        messages: [{ role: 'user', content: 'hi' }],
        onDelta: delta => deltas.push(delta)
    });
    assert.equal(result.content, 'Hello');
    assert.equal(result.toolCalls.length, 1);
    assert.equal(result.toolCalls[0].id, 'call_1');
    assert.equal(result.toolCalls[0].function.name, 'read_target_scripts');
    assert.equal(result.toolCalls[0].function.arguments, '{"target":"Sprite1"}');
    assert.equal(result.finishReason, 'tool_calls');
    assert.deepEqual(result.usage, { total_tokens: 7 });
    assert.equal(deltas.join(''), 'Hello');
});

test('parses a non-streaming JSON response', async () => {
    const client = new NimClient({
        apiKey: 'nvapi-test',
        fetchImpl: async () => jsonResponse({
            choices: [{
                message: {
                    content: 'Done',
                    tool_calls: [{
                        id: 'call_2',
                        function: { name: 'get_project_overview', arguments: '{}' }
                    }]
                },
                finish_reason: 'stop'
            }],
            usage: { total_tokens: 2 }
        })
    });
    const result = await client.chat({
        model: 'test/model',
        messages: [{ role: 'user', content: 'hi' }],
        stream: false
    });
    assert.equal(result.content, 'Done');
    assert.equal(result.toolCalls[0].function.name, 'get_project_overview');
});

test('maps authentication errors to a clear NimError', async () => {
    const client = new NimClient({
        apiKey: 'bad',
        fetchImpl: async () => jsonResponse({ error: { message: 'invalid key' } }, 401)
    });
    await assert.rejects(
        () => client.chat({ model: 'test/model', messages: [{ role: 'user', content: 'hi' }] }),
        error => error instanceof NimError && error.kind === 'auth' && error.status === 401
    );
});

test('retries a rate limit and then succeeds', async () => {
    let calls = 0;
    const client = new NimClient({
        apiKey: 'nvapi-test',
        maxRetries: 1,
        fetchImpl: async () => {
            calls++;
            if (calls === 1) return jsonResponse({ error: { message: 'slow down' } }, 429);
            return jsonResponse({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] });
        }
    });
    const result = await client.chat({
        model: 'test/model',
        messages: [{ role: 'user', content: 'hi' }],
        stream: false
    });
    assert.equal(result.content, 'ok');
    assert.equal(calls, 2);
});

test('lists models and marks tool support', async () => {
    const client = new NimClient({
        apiKey: 'nvapi-test',
        fetchImpl: async () => jsonResponse({
            data: [
                { id: 'b/model', context_window: 8192, supports_tools: false },
                { id: 'a/model', context_window: 1048576, supports_tools: true, supports_thinking: true }
            ]
        })
    });
    const models = await client.listModels();
    assert.equal(models[0].id, 'a/model');
    assert.equal(models[0].supportsTools, true);
    assert.equal(models[0].contextWindow, 1048576);
    assert.equal(models[1].id, 'b/model');
});
