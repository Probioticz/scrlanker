import { ProjectBridge } from './bridge.js';
import { AgentPanel } from './ui/panel.js';

export class NimAgentExtension {
    constructor(Scratch) {
        this.Scratch = Scratch;
        this.vm = Scratch.vm;
        if (!this.vm) throw new Error('The NIM Agent needs the MistWarp VM. Load it in the editor.');
        const fetchImpl = (url, options) => {
            if (typeof Scratch.fetch === 'function') return Scratch.fetch(url, options);
            if (typeof globalThis.fetch === 'function') return globalThis.fetch(url, options);
            throw new Error('This MistWarp build does not provide Scratch.fetch.');
        };
        this.bridge = new ProjectBridge(this.vm, { fetch: fetchImpl });
        this.panel = new AgentPanel({
            scratch: Scratch,
            vm: this.vm,
            bridge: this.bridge,
            fetchImpl
        });
        this.panel.mount();
        this.lastError = null;
    }

    getInfo() {
        return {
            id: 'mistwarpnimagent',
            name: 'NIM Agent',
            color1: '#76b900',
            color2: '#5f9700',
            color3: '#4c7a00',
            blocks: [
                {
                    opcode: 'open',
                    blockType: this.Scratch.BlockType.COMMAND,
                    text: 'open NIM agent'
                },
                {
                    opcode: 'ask',
                    blockType: this.Scratch.BlockType.COMMAND,
                    text: 'ask NIM agent [PROMPT]',
                    arguments: {
                        PROMPT: {
                            type: this.Scratch.ArgumentType.STRING,
                            defaultValue: 'make the sprite jump when the space key is pressed'
                        }
                    }
                },
                '---',
                {
                    opcode: 'status',
                    blockType: this.Scratch.BlockType.REPORTER,
                    text: 'agent status'
                },
                {
                    opcode: 'lastReply',
                    blockType: this.Scratch.BlockType.REPORTER,
                    text: 'agent last reply'
                },
                {
                    opcode: 'undo',
                    blockType: this.Scratch.BlockType.COMMAND,
                    text: 'undo agent change'
                },
                {
                    opcode: 'clear',
                    blockType: this.Scratch.BlockType.COMMAND,
                    text: 'clear agent conversation'
                }
            ]
        };
    }

    open() {
        this.panel.open();
    }

    async ask(args) {
        try {
            this.lastError = null;
            return await this.panel.ask(String(args && args.PROMPT || ''));
        } catch (error) {
            this.lastError = error;
            return '';
        }
    }

    status() {
        const status = this.panel.status();
        if (status.busy) return 'working';
        if (status.lastError) return 'error';
        return 'idle';
    }

    lastReply() {
        return this.panel.session.lastReply || '';
    }

    undo() {
        this.panel.undo();
    }

    clear() {
        this.panel.clearConversation();
    }
}
