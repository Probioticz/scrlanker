import { truncate } from '../util/text.js';

export const estimateTokens = messages => Math.ceil(JSON.stringify(messages || []).length / 4);

const groupMessages = messages => {
    const groups = [];
    let current = null;
    for (const message of messages) {
        if (!message) continue;
        if (message.role === 'user' || (message.role === 'assistant' && !current)) {
            current = [message];
            groups.push(current);
        } else if (message.role === 'assistant' && current && current[current.length - 1].role === 'tool') {
            current = [message];
            groups.push(current);
        } else {
            if (!current) {
                current = [];
                groups.push(current);
            }
            current.push(message);
        }
    }
    return groups;
};

const shrinkMessage = (message, maxContent) => {
    if (!message || typeof message.content !== 'string') return message;
    if (message.content.length <= maxContent) return message;
    return { ...message, content: truncate(message.content, maxContent, 'shortened to fit the model context') };
};

export const trimMessages = (messages, options = {}) => {
    const contextWindow = options.contextWindow || 32768;
    const maxTokens = options.maxTokens || 8192;
    const overheadChars = options.overheadChars || 0;
    const budgetTokens = Math.max(8000, contextWindow - maxTokens - 2000);
    const budgetChars = budgetTokens * 4;

    const system = messages.find(message => message.role === 'system') || null;
    const rest = messages.filter(message => message.role !== 'system');
    let groups = groupMessages(rest);
    let dropped = 0;

    const size = () => JSON.stringify([system, ...groups.flat()]).length + overheadChars;
    while (groups.length > 1 && size() > budgetChars) {
        groups.shift();
        dropped++;
    }

    let kept = groups.flat();
    if (size() > budgetChars) {
        const perMessage = Math.max(4000, Math.floor(budgetChars / Math.max(1, kept.length + 1)));
        kept = kept.map(message => shrinkMessage(message, perMessage));
    }

    return {
        messages: system ? [system, ...kept] : kept,
        dropped,
        estimatedTokens: estimateTokens(system ? [system, ...kept] : kept)
    };
};

export const parseTextToolCall = text => {
    const source = String(text || '');
    const blocks = Array.from(source.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
    for (let i = blocks.length - 1; i >= 0; i--) {
        try {
            const parsed = JSON.parse(blocks[i][1]);
            if (parsed && typeof parsed.tool === 'string') {
                return { tool: parsed.tool, args: parsed.args || {} };
            }
            if (parsed && typeof parsed.final === 'string') {
                return { final: parsed.final };
            }
        } catch (error) {
            // Try the next block.
        }
    }
    try {
        const parsed = JSON.parse(source.trim());
        if (parsed && typeof parsed.tool === 'string') return { tool: parsed.tool, args: parsed.args || {} };
        if (parsed && typeof parsed.final === 'string') return { final: parsed.final };
    } catch (error) {
        // Not a bare JSON response.
    }
    return null;
};
