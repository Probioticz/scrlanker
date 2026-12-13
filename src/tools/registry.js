import { validateArgs } from '../util/schema.js';

export class ToolRegistry {
    constructor(tools) {
        this.tools = new Map(tools.map(tool => [tool.name, tool]));
    }

    get size() {
        return this.tools.size;
    }

    specs() {
        return Array.from(this.tools.values()).map(tool => ({
            type: 'function',
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters
            }
        }));
    }

    catalog() {
        return Array.from(this.tools.values()).map(tool => {
            const args = tool.parameters && tool.parameters.properties
                ? Object.keys(tool.parameters.properties)
                : [];
            return `- ${tool.name}(${args.join(', ')}): ${tool.description}`;
        }).join('\n');
    }

    names() {
        return Array.from(this.tools.keys());
    }

    has(name) {
        return this.tools.has(name);
    }

    async call(name, args, context) {
        const tool = this.tools.get(name);
        if (!tool) {
            return {
                ok: false,
                error: `Unknown tool "${name}". Available tools: ${this.names().join(', ')}.`
            };
        }
        if (context && context.signal && context.signal.aborted) {
            return { ok: false, error: 'The run was stopped.' };
        }
        const checked = validateArgs(tool.parameters, args);
        if (!checked.ok) {
            return { ok: false, error: checked.error, tool: name };
        }
        try {
            const result = await tool.handler(checked.args, context);
            if (result === undefined) return { ok: true, tool: name };
            if (result && typeof result === 'object' && !Array.isArray(result)) {
                return {
                    ...result,
                    ...(typeof result.ok === 'undefined' ? { ok: true } : {}),
                    ...(typeof result.tool === 'undefined' ? { tool: name } : {})
                };
            }
            return result;
        } catch (error) {
            return {
                ok: false,
                tool: name,
                error: (error && error.message) || String(error),
                code: error && error.code ? error.code : null,
                currentRevision: error && error.currentRevision ? error.currentRevision : null
            };
        }
    }
}
