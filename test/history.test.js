import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateTokens, parseTextToolCall, trimMessages } from '../src/agent/history.js';

test('parses fenced and bare JSON tool calls', () => {
    assert.deepEqual(
        parseTextToolCall('```json\n{"tool":"read_target_scripts","args":{"target":"Sprite1"}}\n```'),
        { tool: 'read_target_scripts', args: { target: 'Sprite1' } }
    );
    assert.deepEqual(
        parseTextToolCall('{"tool":"get_project_overview","args":{}}'),
        { tool: 'get_project_overview', args: {} }
    );
    assert.deepEqual(
        parseTextToolCall('```json\n{"final":"done"}\n```'),
        { final: 'done' }
    );
    assert.equal(parseTextToolCall('Just prose.'), null);
});

test('trims old turns but keeps the current one', () => {
    const messages = [{ role: 'system', content: 'system' }];
    for (let i = 0; i < 40; i++) {
        messages.push({ role: 'user', content: `question ${i} ${'x'.repeat(500)}` });
        messages.push({ role: 'assistant', content: `answer ${i} ${'y'.repeat(500)}` });
    }
    const trimmed = trimMessages(messages, { contextWindow: 10000, maxTokens: 1024 });
    assert.ok(trimmed.dropped > 0);
    assert.equal(trimmed.messages[0].role, 'system');
    const lastUser = trimmed.messages.filter(message => message.role === 'user').pop();
    assert.match(lastUser.content, /question 39/);
});

test('keeps tool call groups together', () => {
    const messages = [
        { role: 'system', content: 'system' },
        { role: 'user', content: 'old' },
        { role: 'assistant', content: '', tool_calls: [{ id: '1' }] },
        { role: 'tool', tool_call_id: '1', content: 'result' },
        { role: 'user', content: 'new' }
    ];
    const trimmed = trimMessages(messages, { contextWindow: 100000, maxTokens: 1024 });
    assert.equal(trimmed.dropped, 0);
    assert.equal(trimmed.messages.length, 5);
});

test('estimates tokens from JSON length', () => {
    assert.ok(estimateTokens([{ role: 'user', content: 'x'.repeat(400) }]) >= 100);
});
