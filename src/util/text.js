const SOUP = '!#%()*+,-./:;=?@[]^_`{|}~ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const uid = (prefix = '') => {
    let out = '';
    for (let i = 0; i < 20; i++) out += SOUP[(Math.random() * SOUP.length) | 0];
    return prefix + out;
};

export const hashText = value => {
    const text = String(value ?? '');
    let a = 0x811c9dc5;
    let b = 0x9747b28c;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        a = Math.imul(a ^ code, 0x01000193);
        b = Math.imul(b ^ code, 0x5bd1e995);
        b ^= b >>> 13;
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
};

export const stableStringify = value => {
    if (value === null || typeof value !== 'object') {
        const json = JSON.stringify(value);
        return typeof json === 'undefined' ? 'null' : json;
    }
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
    const keys = Object.keys(value)
        .filter(key => typeof value[key] !== 'undefined' && typeof value[key] !== 'function')
        .sort();
    return `{${keys.map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
};

export const truncate = (value, max = 20000, note = '') => {
    const text = String(value ?? '');
    if (text.length <= max) return text;
    const suffix = `\n…[truncated ${text.length - max} characters${note ? `; ${note}` : ''}]`;
    return text.slice(0, Math.max(0, max - suffix.length)) + suffix;
};

export const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const toNumber = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
};

export const toBool = value => value === true || value === 'true' || value === 1 || value === '1';

export const firstLine = (value, max = 120) => {
    const line = String(value ?? '').split('\n').find(part => part.trim()) || '';
    const trimmed = line.trim();
    return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
};

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
