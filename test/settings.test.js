import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, SettingsStore, normalizeSettings } from '../src/ui/settings.js';

class MemoryStorage {
    constructor() {
        this.map = new Map();
    }

    getItem(key) {
        return this.map.has(key) ? this.map.get(key) : null;
    }

    setItem(key, value) {
        this.map.set(key, value);
    }
}

test('normalizes settings and clamps numeric values', () => {
    const settings = normalizeSettings({
        temperature: 9,
        maxTokens: 10,
        maxSteps: 999,
        toolMode: 'nope',
        theme: 'neon'
    });
    assert.equal(settings.temperature, 2);
    assert.equal(settings.maxTokens, 256);
    assert.equal(settings.maxSteps, 60);
    assert.equal(settings.toolMode, 'auto');
    assert.equal(settings.theme, 'auto');
});

test('persists a remembered key and drops an unremembered one', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    const saved = store.save({ ...DEFAULT_SETTINGS, apiKey: 'nvapi-secret', rememberKey: true });
    assert.equal(saved.apiKey, 'nvapi-secret');
    assert.match(storage.getItem('mistwarp.nimAgent.settings.v1'), /nvapi-secret/);

    store.save({ ...saved, rememberKey: false });
    assert.doesNotMatch(storage.getItem('mistwarp.nimAgent.settings.v1'), /nvapi-secret/);
});

test('forgets the key', () => {
    const store = new SettingsStore(new MemoryStorage());
    store.save({ ...DEFAULT_SETTINGS, apiKey: 'nvapi-secret' });
    const cleared = store.clearKey();
    assert.equal(cleared.apiKey, '');
    assert.equal(store.load().apiKey, '');
});
