import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt } from '../src/agent/prompt.js';
import { CHEATSHEET, guideSection } from '../src/agent/guide.js';

test('system prompt includes the FRACTCH cheatsheet and workflow', () => {
    const prompt = buildSystemPrompt({ toolMode: 'native', model: 'test/model' });
    assert.match(prompt, /FRACTCH/);
    assert.match(prompt, /get_project_overview/);
    assert.match(prompt, /read_target_scripts/);
    assert.doesNotMatch(prompt, /TOOL PROTOCOL/);
});

test('text mode adds the tool protocol and catalog', () => {
    const prompt = buildSystemPrompt({
        toolMode: 'text',
        toolCatalog: '- do_thing(target): does a thing'
    });
    assert.match(prompt, /TOOL PROTOCOL/);
    assert.match(prompt, /do_thing/);
    assert.match(prompt, /TOOL RESULT/);
});

test('guide sections are available and searchable', () => {
    assert.match(CHEATSHEET, /append\(items/);
    const lists = guideSection('lists');
    assert.match(lists, /for thing in inventory/);
    const missing = guideSection('nope');
    assert.equal(missing.error.includes('Unknown section'), true);
    assert.ok(missing.sections.includes('gotchas'));
});
