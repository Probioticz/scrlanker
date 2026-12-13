import { DEFAULT_BASE_URL, DEFAULT_MODEL, normalizeBaseUrl } from '../agent/nim.js';
import { clamp } from '../util/text.js';

const STORAGE_KEY = 'mistwarp.nimAgent.settings.v1';

export const DEFAULT_SETTINGS = {
    apiKey: '',
    rememberKey: true,
    baseUrl: DEFAULT_BASE_URL,
    model: DEFAULT_MODEL,
    temperature: 0.2,
    maxTokens: 8192,
    maxSteps: 24,
    toolMode: 'auto',
    confirmDeletes: true,
    theme: 'auto'
};

export const normalizeSettings = value => {
    const input = value && typeof value === 'object' ? value : {};
    return {
        apiKey: typeof input.apiKey === 'string' ? input.apiKey : '',
        rememberKey: input.rememberKey !== false,
        baseUrl: normalizeBaseUrl(input.baseUrl || DEFAULT_BASE_URL),
        model: String(input.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL,
        temperature: clamp(Number(input.temperature) || 0, 0, 2),
        maxTokens: Math.round(clamp(Number(input.maxTokens) || 8192, 256, 65536)),
        maxSteps: Math.round(clamp(Number(input.maxSteps) || 24, 1, 60)),
        toolMode: ['auto', 'native', 'text'].includes(input.toolMode) ? input.toolMode : 'auto',
        confirmDeletes: input.confirmDeletes !== false,
        theme: ['auto', 'light', 'dark'].includes(input.theme) ? input.theme : 'auto'
    };
};

export class SettingsStore {
    constructor(storage) {
        this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        this.memory = null;
    }

    load() {
        if (this.memory) return { ...this.memory };
        let parsed = {};
        try {
            const raw = this.storage && this.storage.getItem(STORAGE_KEY);
            if (raw) parsed = JSON.parse(raw);
        } catch (error) {
            parsed = {};
        }
        const settings = normalizeSettings({ ...DEFAULT_SETTINGS, ...parsed });
        if (parsed.rememberKey === false) settings.apiKey = '';
        this.memory = settings;
        return { ...settings };
    }

    save(value) {
        const settings = normalizeSettings(value);
        this.memory = settings;
        try {
            if (this.storage) {
                const stored = { ...settings, apiKey: settings.rememberKey ? settings.apiKey : '' };
                this.storage.setItem(STORAGE_KEY, JSON.stringify(stored));
            }
        } catch (error) {
            // Private browsing or a full quota: keep settings in memory only.
        }
        return { ...settings };
    }

    clearKey() {
        const settings = { ...this.load(), apiKey: '' };
        return this.save(settings);
    }
}
