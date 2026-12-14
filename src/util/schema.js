const matchesType = (value, type) => {
    if (type === 'any') return true;
    if (type === 'integer') {
        return Number.isInteger(value) || (typeof value === 'string' && /^-?\d+$/.test(value.trim()));
    }
    if (type === 'number') {
        return (typeof value === 'number' && Number.isFinite(value)) ||
            (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));
    }
    if (type === 'boolean') return typeof value === 'boolean' || value === 'true' || value === 'false';
    if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
    if (type === 'array') return Array.isArray(value);
    return typeof value === type;
};

export const validateArgs = (schema, value) => {
    const args = value === undefined || value === null ? {} : value;
    if (!schema || typeof schema !== 'object') return { ok: true, args };
    if (!matchesType(args, 'object')) {
        return { ok: false, error: 'Arguments must be a JSON object.' };
    }

    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const key of required) {
        if (typeof args[key] === 'undefined' || args[key] === null || args[key] === '') {
            return { ok: false, error: `Missing required argument "${key}".` };
        }
    }

    const properties = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
    for (const [key, definition] of Object.entries(properties)) {
        const item = args[key];
        if (typeof item === 'undefined' || item === null) continue;
        if (definition && definition.type && !matchesType(item, definition.type)) {
            return { ok: false, error: `Argument "${key}" must be ${definition.type}.` };
        }
        if (definition && Array.isArray(definition.enum) && !definition.enum.includes(item)) {
            return {
                ok: false,
                error: `Argument "${key}" must be one of: ${definition.enum.map(String).join(', ')}.`
            };
        }
        if (definition && definition.type === 'number' && typeof item !== 'number') {
            args[key] = Number(item);
        }
        if (definition && definition.type === 'integer' && typeof item !== 'number') {
            args[key] = Number(item);
        }
        if (definition && definition.type === 'boolean' && typeof item !== 'boolean') {
            args[key] = item === 'true';
        }
        if (definition && definition.maxLength && String(item).length > definition.maxLength) {
            return { ok: false, error: `Argument "${key}" is longer than ${definition.maxLength} characters.` };
        }
    }
    return { ok: true, args };
};
