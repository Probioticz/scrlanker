import test from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, diffStats } from '../src/util/diff.js';

test('returns an empty diff for identical text', () => {
    assert.equal(diffLines('a\nb\n', 'a\nb\n'), '');
});

test('shows additions and deletions in a unified hunk', () => {
    const diff = diffLines('one\ntwo\nthree\n', 'one\nTWO\nthree\nfour\n');
    assert.match(diff, /@@ -1,3 \+1,4 @@/);
    assert.match(diff, /-two/);
    assert.match(diff, /\+TWO/);
    assert.match(diff, /\+four/);
});

test('counts added and removed lines', () => {
    assert.deepEqual(diffStats('a\nb\n', 'a\nc\nd\n'), { added: 2, removed: 1 });
});

test('truncates very large diffs', () => {
    const before = Array.from({ length: 1000 }, (_, index) => `old ${index}`).join('\n');
    const after = Array.from({ length: 1000 }, (_, index) => `new ${index}`).join('\n');
    const diff = diffLines(before, after, { maxLines: 20 });
    assert.match(diff, /diff truncated/);
    assert.ok(diff.split('\n').length <= 22);
});
