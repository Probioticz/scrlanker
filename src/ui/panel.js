import { AgentSession } from '../agent/agent.js';
import { NimClient, DEFAULT_BASE_URL, DEFAULT_MODEL } from '../agent/nim.js';
import { createTools } from '../tools/index.js';
import { ToolRegistry } from '../tools/registry.js';
import { renderDiff, renderMarkdown } from './markdown.js';
import { SettingsStore, normalizeSettings } from './settings.js';
import { STYLES } from './styles.js';
import { firstLine, truncate } from '../util/text.js';

const HOST_ID = 'mistwarp-nim-agent-host';

const TEMPLATE = `
<div class="mw-root">
  <button class="mw-fab" id="mw-fab" type="button" title="Open NIM Agent" aria-label="Open NIM Agent">
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2.5 14.6 9.4 21.5 12l-6.9 2.6L12 21.5l-2.6-6.9L2.5 12l6.9-2.6L12 2.5Z" fill="currentColor"/>
    </svg>
  </button>
  <section class="mw-panel" id="mw-panel" role="dialog" aria-label="NIM Agent" hidden>
    <header class="mw-head">
      <div class="mw-brand"><span class="mw-dot"></span><strong>NIM Agent</strong></div>
      <div class="mw-head-actions">
        <button class="mw-icon" id="mw-undo" type="button" title="Undo last agent change" aria-label="Undo last agent change">&#8630;</button>
        <button class="mw-icon" id="mw-clear" type="button" title="Clear conversation" aria-label="Clear conversation">&#9003;</button>
        <button class="mw-icon" id="mw-settings-toggle" type="button" title="Settings" aria-label="Settings">&#9881;</button>
        <button class="mw-icon" id="mw-close" type="button" title="Close" aria-label="Close">&#10005;</button>
      </div>
    </header>
    <div class="mw-subhead">
      <span class="mw-pill" id="mw-model-pill">model</span>
      <span class="mw-pill" id="mw-status-pill">Ready</span>
    </div>
    <div class="mw-settings" id="mw-settings" hidden>
      <h3>Connection</h3>
      <div class="mw-settings-grid">
        <label class="mw-field"><span>NVIDIA NIM API key</span>
          <div class="mw-row">
            <input id="mw-api-key" type="password" autocomplete="off" spellcheck="false" placeholder="nvapi-...">
            <button class="mw-button" id="mw-show-key" type="button">Show</button>
          </div>
        </label>
        <label class="mw-field"><span>Base URL</span>
          <input id="mw-base-url" type="text" spellcheck="false" placeholder="https://integrate.api.nvidia.com/v1">
        </label>
        <label class="mw-field"><span>Model</span>
          <div class="mw-row">
            <input id="mw-model" type="text" list="mw-model-list" spellcheck="false" placeholder="moonshotai/kimi-k3.1-pro">
            <button class="mw-button" id="mw-refresh-models" type="button">Refresh</button>
          </div>
        </label>
        <datalist id="mw-model-list"></datalist>
        <div class="mw-hint" id="mw-model-hint">Refresh to load the models available to this key.</div>
        <label class="mw-field"><span>Tool calling</span>
          <select id="mw-tool-mode">
            <option value="auto">Auto</option>
            <option value="native">Native tools only</option>
            <option value="text">JSON tool protocol</option>
          </select>
        </label>
        <label class="mw-field"><span>Temperature</span>
          <input id="mw-temperature" type="number" min="0" max="2" step="0.1">
        </label>
        <label class="mw-field"><span>Max tokens per reply</span>
          <input id="mw-max-tokens" type="number" min="256" max="65536" step="256">
        </label>
        <label class="mw-field"><span>Max tool steps</span>
          <input id="mw-max-steps" type="number" min="1" max="60" step="1">
        </label>
        <label class="mw-check"><input id="mw-remember-key" type="checkbox"> Remember the key in this browser</label>
        <label class="mw-check"><input id="mw-confirm-deletes" type="checkbox"> Ask before deleting sprites</label>
        <label class="mw-field"><span>Theme</span>
          <select id="mw-theme">
            <option value="auto">Match MistWarp / system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <div class="mw-row">
          <button class="mw-button mw-primary" id="mw-save-settings" type="button">Save</button>
          <button class="mw-button" id="mw-forget-key" type="button">Forget key</button>
          <button class="mw-button" id="mw-get-key" type="button">Get a key</button>
        </div>
        <p class="mw-hint">The key is sent only to the base URL above. It is never written into the project. A key stored in the browser is readable by anything running on this page.</p>
      </div>
    </div>
    <div class="mw-messages" id="mw-messages" role="log" aria-live="polite"></div>
    <div class="mw-suggestions" id="mw-suggestions">
      <button class="mw-chip" type="button">Make a simple catch game</button>
      <button class="mw-chip" type="button">Add a title screen</button>
      <button class="mw-chip" type="button">Fix the script problems</button>
      <button class="mw-chip" type="button">Explain this project</button>
    </div>
    <div class="mw-composer">
      <textarea id="mw-input" rows="2" placeholder="Ask the agent to build or change something..." aria-label="Message"></textarea>
      <div class="mw-actions">
        <button class="mw-stop" id="mw-stop" type="button" hidden>Stop</button>
        <button class="mw-send" id="mw-send" type="button">Send</button>
      </div>
    </div>
    <footer class="mw-status" id="mw-status">Ready</footer>
    <div class="mw-modal" id="mw-modal" hidden>
      <div class="mw-modal-card">
        <h4 id="mw-modal-title">Confirm</h4>
        <p id="mw-modal-message"></p>
        <div class="mw-modal-actions">
          <button class="mw-button" id="mw-modal-cancel" type="button">Cancel</button>
          <button class="mw-button mw-danger" id="mw-modal-confirm" type="button">Confirm</button>
        </div>
      </div>
    </div>
    <div class="mw-toast" id="mw-toast" hidden></div>
  </section>
</div>`;

const formatNumber = value => Number(value || 0).toLocaleString();

const summarizeCall = (name, args) => {
    if (!args || typeof args !== 'object') return '';
    if (name === 'write_target_scripts') return `${args.target || 'target'} · ${String(args.text || '').length} chars`;
    if (name === 'edit_target_scripts') return `${args.target || 'target'} · ${Array.isArray(args.edits) ? args.edits.length : 0} edit(s)`;
    if (name === 'read_target_scripts' || name === 'open_target') return String(args.target || '');
    if (name === 'create_sprite') return String(args.name || '');
    if (name === 'rename_sprite') return `${args.target || ''} -> ${args.name || ''}`;
    if (name === 'add_extension') return String(args.id || '');
    if (name === 'set_variable') return `${args.name || ''} = ${truncate(args.value, 60)}`;
    if (name === 'set_list') return `${args.name || ''} · ${Array.isArray(args.items) ? args.items.length : 0} items`;
    if (name === 'add_costume_svg' || name === 'add_costume_from_url') return String(args.name || '');
    if (name === 'add_tone_sound') return String(args.name || '');
    if (name === 'get_block_reference') return String(args.query || args.extension || '');
    if (name === 'get_fractch_guide') return String(args.section || 'all');
    try {
        return truncate(JSON.stringify(args), 120);
    } catch (error) {
        return '';
    }
};

const summarizeResult = (name, result) => {
    if (!result || typeof result !== 'object') return 'Done';
    if (result.ok === false) return result.error || 'Failed';
    if (name === 'get_project_overview') {
        return `${(result.sprites || []).length} sprite(s) · ${(result.extensions || []).length} extension(s)`;
    }
    if (name === 'read_target_scripts') {
        return `${result.target && result.target.name} · ${result.scriptCount || 0} scripts · revision ${String(result.revision || '').slice(0, 8)}`;
    }
    if (name === 'write_target_scripts' || name === 'edit_target_scripts') {
        const summary = result.summary || {};
        const stats = result.diffStats || {};
        return `${result.target && result.target.name} · ${summary.scriptsChanged || 0} changed, ` +
            `${summary.scriptsCreated || 0} new, ${summary.scriptsRemoved || 0} removed · ` +
            `+${stats.added || 0}/-${stats.removed || 0} lines`;
    }
    if (name === 'create_sprite') return `Created ${result.target && result.target.name}`;
    if (name === 'rename_sprite') return `Renamed to ${result.target && result.target.name}`;
    if (name === 'duplicate_sprite') return `Copied to ${result.target && result.target.name}`;
    if (name === 'delete_sprite') return `Deleted ${result.deleted && result.deleted.name}`;
    if (name === 'set_sprite_properties') return `Updated ${result.target && result.target.name}`;
    if (name === 'add_costume_svg' || name === 'add_costume_from_url') {
        return `Added ${result.costume && result.costume.name} (${result.costume && result.costume.width} x ${result.costume && result.costume.height})`;
    }
    if (name === 'add_tone_sound') return `Added sound ${result.sound && result.sound.name}`;
    if (name === 'set_variable') return `${result.created ? 'Created' : 'Updated'} ${result.variable && result.variable.name}`;
    if (name === 'set_list') return `${result.created ? 'Created' : 'Updated'} list ${result.list && result.list.name} (${result.list && result.list.length})`;
    if (name === 'add_extension') return result.alreadyLoaded ? 'Already loaded' : 'Extension loaded';
    if (name === 'list_extensions') return `${(result.loaded || []).length} loaded`;
    if (name === 'get_block_reference') return `${result.total || 0} match(es)`;
    if (name === 'run_project') return 'Green flag clicked';
    if (name === 'stop_project') return 'Stopped';
    if (name === 'undo_last_action') return result.undone || 'Undone';
    if (name === 'redo_last_action') return result.redone || 'Redone';
    if (name === 'get_undo_status') return `${result.undoDepth || 0} undo · ${result.redoDepth || 0} redo`;
    if (name === 'get_fractch_guide') return typeof result === 'string' ? 'Guide loaded' : 'Guide loaded';
    return 'Done';
};

export class AgentPanel {
    constructor({ scratch, vm, bridge, fetchImpl, settingsStore }) {
        this.scratch = scratch;
        this.vm = vm;
        this.bridge = bridge;
        this.fetchImpl = fetchImpl;
        this.settingsStore = settingsStore || new SettingsStore();
        this.settings = this.settingsStore.load();
        this.client = new NimClient({
            baseUrl: this.settings.baseUrl,
            apiKey: this.settings.apiKey,
            fetchImpl
        });
        this.registry = new ToolRegistry(createTools());
        this.session = new AgentSession({
            client: this.client,
            registry: this.registry,
            bridge,
            settings: this.settings,
            onEvent: event => this.handleEvent(event)
        });

        this.host = null;
        this.shadow = null;
        this.elements = {};
        this.models = [];
        this.streaming = null;
        this.toolRows = new Map();
        this.waiters = [];
        this.modalResolve = null;
        this.toastTimer = null;
        this.pinnedToBottom = true;
        this.busy = false;
        this.lastError = null;

        this.bridge.confirmHandler = request => this.confirm(request);
        this.bridge.onChange = () => this.updateUndoButton();
    }

    mount() {
        const mount = () => {
            if (!document.body) return;
            const existing = document.getElementById(HOST_ID);
            if (existing) existing.remove();
            this.host = document.createElement('div');
            this.host.id = HOST_ID;
            this.shadow = this.host.attachShadow({ mode: 'open' });
            this.shadow.innerHTML = `<style>${STYLES}</style>${TEMPLATE}`;
            document.body.appendChild(this.host);
            this.collectElements();
            this.bind();
            this.renderSettings();
            this.applyTheme();
            this.updateStatus();
            this.updateUndoButton();
            this.showWelcome();
            if (!this.settings.apiKey) {
                this.open();
                this.showSettings(true);
            }
        };
        if (document.body) mount();
        else window.addEventListener('DOMContentLoaded', mount, { once: true });
    }

    collectElements() {
        const get = id => this.shadow.getElementById(id);
        this.elements = {
            fab: get('mw-fab'),
            panel: get('mw-panel'),
            undo: get('mw-undo'),
            clear: get('mw-clear'),
            settingsToggle: get('mw-settings-toggle'),
            close: get('mw-close'),
            modelPill: get('mw-model-pill'),
            statusPill: get('mw-status-pill'),
            settings: get('mw-settings'),
            apiKey: get('mw-api-key'),
            showKey: get('mw-show-key'),
            baseUrl: get('mw-base-url'),
            model: get('mw-model'),
            modelList: get('mw-model-list'),
            modelHint: get('mw-model-hint'),
            refreshModels: get('mw-refresh-models'),
            toolMode: get('mw-tool-mode'),
            temperature: get('mw-temperature'),
            maxTokens: get('mw-max-tokens'),
            maxSteps: get('mw-max-steps'),
            rememberKey: get('mw-remember-key'),
            confirmDeletes: get('mw-confirm-deletes'),
            theme: get('mw-theme'),
            saveSettings: get('mw-save-settings'),
            forgetKey: get('mw-forget-key'),
            getKey: get('mw-get-key'),
            messages: get('mw-messages'),
            suggestions: get('mw-suggestions'),
            input: get('mw-input'),
            send: get('mw-send'),
            stop: get('mw-stop'),
            status: get('mw-status'),
            modal: get('mw-modal'),
            modalTitle: get('mw-modal-title'),
            modalMessage: get('mw-modal-message'),
            modalCancel: get('mw-modal-cancel'),
            modalConfirm: get('mw-modal-confirm'),
            toast: get('mw-toast')
        };
    }

    bind() {
        const el = this.elements;
        el.fab.addEventListener('click', () => this.toggle());
        el.close.addEventListener('click', () => this.close());
        el.settingsToggle.addEventListener('click', () => this.toggleSettings());
        el.clear.addEventListener('click', () => this.clearConversation({ confirm: true }));
        el.undo.addEventListener('click', () => this.undo());
        el.send.addEventListener('click', () => this.send());
        el.stop.addEventListener('click', () => this.session.stop());
        el.input.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                this.send();
            }
        });
        el.input.addEventListener('input', () => this.autoGrow());
        el.messages.addEventListener('scroll', () => {
            const node = el.messages;
            this.pinnedToBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        });
        el.suggestions.addEventListener('click', event => {
            const chip = event.target.closest('.mw-chip');
            if (!chip) return;
            el.input.value = chip.textContent.trim();
            el.input.focus();
            this.autoGrow();
        });
        el.showKey.addEventListener('click', () => {
            const showing = el.apiKey.type === 'text';
            el.apiKey.type = showing ? 'password' : 'text';
            el.showKey.textContent = showing ? 'Show' : 'Hide';
        });
        el.saveSettings.addEventListener('click', () => this.saveSettings());
        el.forgetKey.addEventListener('click', () => this.forgetKey());
        el.getKey.addEventListener('click', () => this.openKeyPage());
        el.refreshModels.addEventListener('click', () => this.refreshModels());
        el.theme.addEventListener('change', () => this.saveSettings({ quiet: true }));
        el.toolMode.addEventListener('change', () => this.saveSettings({ quiet: true }));
        el.confirmDeletes.addEventListener('change', () => this.saveSettings({ quiet: true }));
        el.rememberKey.addEventListener('change', () => this.saveSettings({ quiet: true }));
        el.modalCancel.addEventListener('click', () => this.closeModal(false));
        el.modalConfirm.addEventListener('click', () => this.closeModal(true));
        el.modal.addEventListener('click', event => {
            if (event.target === el.modal) this.closeModal(false);
        });
        this.shadow.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            if (!el.modal.hidden) {
                this.closeModal(false);
                event.preventDefault();
            } else if (!el.settings.hidden) {
                this.showSettings(false);
                event.preventDefault();
            }
        });
    }

    applyTheme() {
        if (!this.host) return;
        this.host.dataset.theme = this.settings.theme === 'auto' ? '' : this.settings.theme;
    }

    renderSettings() {
        const el = this.elements;
        if (!el.apiKey) return;
        el.apiKey.value = this.settings.apiKey;
        el.baseUrl.value = this.settings.baseUrl;
        el.model.value = this.settings.model;
        el.toolMode.value = this.settings.toolMode;
        el.temperature.value = this.settings.temperature;
        el.maxTokens.value = this.settings.maxTokens;
        el.maxSteps.value = this.settings.maxSteps;
        el.rememberKey.checked = this.settings.rememberKey;
        el.confirmDeletes.checked = this.settings.confirmDeletes;
        el.theme.value = this.settings.theme;
        this.renderModelOptions();
    }

    readSettings() {
        const el = this.elements;
        return normalizeSettings({
            apiKey: el.apiKey.value.trim(),
            rememberKey: el.rememberKey.checked,
            baseUrl: el.baseUrl.value.trim() || DEFAULT_BASE_URL,
            model: el.model.value.trim() || DEFAULT_MODEL,
            temperature: Number(el.temperature.value),
            maxTokens: Number(el.maxTokens.value),
            maxSteps: Number(el.maxSteps.value),
            toolMode: el.toolMode.value,
            confirmDeletes: el.confirmDeletes.checked,
            theme: el.theme.value
        });
    }

    saveSettings({ quiet = false } = {}) {
        this.settings = this.settingsStore.save(this.readSettings());
        this.client.configure({ baseUrl: this.settings.baseUrl, apiKey: this.settings.apiKey });
        this.session.updateSettings(this.settings);
        this.applyTheme();
        this.updateStatus();
        this.updateModelHint();
        if (!quiet) this.toast('Settings saved');
    }

    forgetKey() {
        this.settings = this.settingsStore.clearKey();
        this.client.configure({ apiKey: '' });
        this.session.updateSettings(this.settings);
        this.renderSettings();
        this.updateStatus();
        this.toast('API key removed');
    }

    openKeyPage() {
        const url = 'https://build.nvidia.com/';
        try {
            if (this.scratch && typeof this.scratch.openWindow === 'function') {
                Promise.resolve(this.scratch.openWindow(url)).catch(() => {});
            } else {
                window.open(url, '_blank', 'noopener,noreferrer');
            }
        } catch (error) {
            this.toast(`Open ${url} to get a key`, 'error');
        }
    }

    async refreshModels() {
        this.saveSettings({ quiet: true });
        if (!this.settings.apiKey) {
            this.toast('Add an API key first', 'error');
            return;
        }
        const button = this.elements.refreshModels;
        button.disabled = true;
        button.textContent = '...';
        try {
            this.models = await this.client.listModels();
            this.renderModelOptions();
            this.updateModelHint();
            this.toast(`${this.models.length} model(s) available`);
        } catch (error) {
            this.toast(error.message || String(error), 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Refresh';
        }
    }

    renderModelOptions() {
        const list = this.elements.modelList;
        if (!list) return;
        list.innerHTML = '';
        for (const model of this.models.slice(0, 300)) {
            const option = document.createElement('option');
            option.value = model.id;
            option.label = `${model.id}${model.supportsTools ? ' · tools' : ''}${model.contextWindow ? ` · ${formatNumber(model.contextWindow)} ctx` : ''}`;
            list.appendChild(option);
        }
    }

    updateModelHint() {
        const node = this.elements.modelHint;
        if (!node) return;
        const info = this.models.find(model => model.id === this.settings.model);
        if (!info) {
            node.textContent = this.models.length
                ? 'This model is not in the list. It may still work if the endpoint accepts it.'
                : 'Refresh to load the models available to this key.';
            return;
        }
        const tools = info.supportsTools ? 'tool calling: yes' : 'tool calling: not advertised';
        const context = info.contextWindow ? `context: ${formatNumber(info.contextWindow)}` : 'context: unknown';
        node.textContent = `${tools} · ${context}${info.supportsThinking ? ' · thinking' : ''}`;
    }

    updateStatus() {
        const el = this.elements;
        if (!el.status) return;
        const usage = this.session.usage || {};
        const tokens = usage.total_tokens || (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
        el.modelPill.textContent = this.settings.model;
        el.modelPill.title = this.settings.model;
        const state = this.busy ? 'Working' : this.lastError ? 'Error' : 'Ready';
        el.statusPill.textContent = state;
        el.statusPill.className = `mw-pill${this.busy ? ' mw-working' : ''}${!this.busy && this.lastError ? ' mw-error' : ''}`;
        el.status.textContent = `${this.settings.model} · ${this.settings.toolMode} · ` +
            `${formatNumber(tokens)} tokens · ${this.settings.maxSteps} step limit`;
        el.send.hidden = this.busy;
        el.stop.hidden = !this.busy;
        el.send.disabled = this.busy;
    }

    updateUndoButton() {
        if (this.elements.undo) this.elements.undo.disabled = !this.bridge.undoStack.length;
    }

    setBusy(busy) {
        this.busy = Boolean(busy);
        this.updateStatus();
        if (this.elements.input) {
            this.elements.input.placeholder = busy
                ? 'Working... press Stop to interrupt'
                : 'Ask the agent to build or change something...';
        }
    }

    open() {
        if (!this.elements.panel) return;
        this.elements.panel.hidden = false;
        this.scrollToBottom(true);
        setTimeout(() => this.elements.input && this.elements.input.focus(), 30);
        if (this.settings.apiKey && !this.models.length) this.refreshModels();
    }

    close() {
        if (!this.elements.panel) return;
        this.elements.panel.hidden = true;
        if (!this.elements.modal.hidden) this.closeModal(false);
    }

    toggle() {
        if (!this.elements.panel) return;
        if (this.elements.panel.hidden) this.open();
        else this.close();
    }

    showSettings(show) {
        if (!this.elements.settings) return;
        this.elements.settings.hidden = !show;
        if (show) this.renderSettings();
    }

    toggleSettings() {
        this.showSettings(this.elements.settings.hidden);
    }

    autoGrow() {
        const input = this.elements.input;
        if (!input) return;
        input.style.height = 'auto';
        input.style.height = `${Math.min(150, input.scrollHeight)}px`;
    }

    scrollToBottom(force = false) {
        if (!this.elements.messages) return;
        if (!force && !this.pinnedToBottom) return;
        const node = this.elements.messages;
        node.scrollTop = node.scrollHeight;
        this.pinnedToBottom = true;
    }

    showWelcome() {
        if (!this.elements.messages) return;
        if (this.elements.messages.querySelector('.mw-msg, .mw-tool')) {
            this.elements.suggestions.hidden = true;
            return;
        }
        this.elements.messages.innerHTML = '';
        const empty = document.createElement('div');
        empty.className = 'mw-empty';
        const title = document.createElement('strong');
        title.textContent = 'Build with the NIM Agent';
        const text = document.createElement('span');
        text.textContent = 'Describe a game, a mechanic or a fix. The agent reads your project, writes FRACTCH scripts, and uses the standard MistWarp tools for sprites, costumes, sounds and extensions.';
        empty.append(title, text);
        this.elements.messages.appendChild(empty);
        this.elements.suggestions.hidden = false;
    }

    hideWelcome() {
        if (!this.elements.messages) return;
        const empty = this.elements.messages.querySelector('.mw-empty');
        if (empty) empty.remove();
        this.elements.suggestions.hidden = true;
    }

    appendMessage(role, text, className) {
        this.hideWelcome();
        const wrap = document.createElement('div');
        wrap.className = `mw-msg mw-${className || role}`;
        const label = document.createElement('div');
        label.className = 'mw-msg-role';
        label.textContent = role;
        const body = document.createElement('div');
        body.className = 'mw-msg-body';
        if (className === 'assistant') body.innerHTML = renderMarkdown(text);
        else body.textContent = text;
        wrap.append(label, body);
        this.elements.messages.appendChild(wrap);
        this.scrollToBottom();
        return { wrap, body };
    }

    appendUser(text) {
        this.appendMessage('You', text, 'user');
    }

    ensureStreaming() {
        if (this.streaming) return this.streaming;
        const created = this.appendMessage('Agent', '', 'assistant');
        this.streaming = { ...created, text: '', raf: 0 };
        return this.streaming;
    }

    appendAssistantDelta(delta) {
        const streaming = this.ensureStreaming();
        streaming.text += delta;
        if (streaming.raf) return;
        streaming.raf = requestAnimationFrame(() => {
            streaming.raf = 0;
            streaming.body.innerHTML = renderMarkdown(streaming.text);
            this.scrollToBottom();
        });
    }

    finalizeAssistant(text) {
        const value = typeof text === 'string' ? text : '';
        if (this.streaming) {
            const streaming = this.streaming;
            this.streaming = null;
            if (streaming.raf) cancelAnimationFrame(streaming.raf);
            const finalText = value || streaming.text;
            if (!finalText.trim()) {
                streaming.wrap.remove();
                return;
            }
            streaming.body.innerHTML = renderMarkdown(finalText);
            this.scrollToBottom();
            return;
        }
        if (value.trim()) this.appendMessage('Agent', value, 'assistant');
    }

    appendNotice(text) {
        this.appendMessage('', text, 'notice');
    }

    appendError(text) {
        this.lastError = text;
        this.appendMessage('Error', text, 'error');
        this.updateStatus();
    }

    appendTool(tool) {
        this.hideWelcome();
        const wrap = document.createElement('div');
        wrap.className = 'mw-tool';
        const head = document.createElement('div');
        head.className = 'mw-tool-head';
        const spinner = document.createElement('span');
        spinner.className = 'mw-spinner';
        const name = document.createElement('span');
        name.className = 'mw-tool-name';
        name.textContent = tool.name;
        const status = document.createElement('span');
        status.className = 'mw-tool-status';
        status.textContent = 'running';
        head.append(spinner, name, status);
        const summary = document.createElement('div');
        summary.className = 'mw-tool-summary';
        summary.textContent = summarizeCall(tool.name, tool.args);
        const details = document.createElement('details');
        const detailsSummary = document.createElement('summary');
        detailsSummary.textContent = 'Details';
        const pre = document.createElement('pre');
        details.append(detailsSummary, pre);
        wrap.append(head, summary, details);
        this.elements.messages.appendChild(wrap);
        const row = { wrap, head, spinner, name, status, summary, details, pre, started: Date.now(), args: tool.args };
        this.toolRows.set(tool.id, row);
        this.scrollToBottom();
    }

    finishTool(tool, result) {
        let row = this.toolRows.get(tool.id);
        if (!row) {
            this.appendTool(tool);
            row = this.toolRows.get(tool.id);
        }
        if (!row) return;
        if (row.spinner && row.spinner.parentNode) row.spinner.remove();
        const ok = result && result.ok !== false;
        row.status.textContent = ok ? 'ok' : 'failed';
        row.status.classList.add(ok ? 'mw-ok' : 'mw-fail');
        row.summary.textContent = summarizeResult(tool.name, result);
        const hasDiff = result && typeof result.diff === 'string' && result.diff.trim();
        const hasError = result && result.error;
        if (hasDiff || hasError) {
            row.details.open = Boolean(hasError);
            if (hasDiff) {
                const diff = document.createElement('pre');
                diff.className = 'mw-diff';
                diff.innerHTML = renderDiff(result.diff);
                row.details.insertBefore(diff, row.pre);
            }
            if (hasError) {
                row.pre.textContent = String(result.error);
            } else {
                row.pre.textContent = truncate(JSON.stringify(result, null, 2), 6000);
            }
        } else {
            row.pre.textContent = truncate(JSON.stringify(result, null, 2), 6000);
        }
        this.toolRows.delete(tool.id);
        this.updateUndoButton();
        this.scrollToBottom();
    }

    handleEvent(event) {
        if (!event || !this.elements.messages) return;
        switch (event.type) {
        case 'user':
            this.appendUser(event.text);
            break;
        case 'assistant_delta':
            this.appendAssistantDelta(event.text || '');
            break;
        case 'assistant_end':
            this.finalizeAssistant(event.text || '');
            break;
        case 'tool_start':
            this.appendTool(event.tool);
            break;
        case 'tool_end':
            this.finishTool(event.tool, event.result);
            break;
        case 'notice':
            this.appendNotice(event.text);
            break;
        case 'error':
            this.lastError = event.error && event.error.message || 'Unknown error';
            this.appendError(this.lastError);
            this.toast(this.lastError, 'error');
            break;
        case 'final':
            this.lastError = null;
            this.scrollToBottom();
            break;
        case 'done':
            this.resolveWaiters(event.text || this.session.lastReply || '');
            this.setBusy(false);
            this.updateStatus();
            break;
        case 'state':
            this.setBusy(event.busy);
            break;
        case 'usage':
            this.updateStatus();
            break;
        case 'models':
            this.models = event.models || [];
            this.renderModelOptions();
            this.updateModelHint();
            break;
        case 'clear':
            this.elements.messages.innerHTML = '';
            this.streaming = null;
            this.toolRows.clear();
            this.lastError = null;
            this.showWelcome();
            this.updateStatus();
            break;
        default:
            break;
        }
    }

    resolveWaiters(text) {
        const waiters = this.waiters;
        this.waiters = [];
        for (const waiter of waiters) waiter.resolve(text || '');
    }

    async send() {
        const input = this.elements.input;
        const text = input.value.trim();
        if (!text || this.busy) return;
        if (!this.settings.apiKey) {
            this.showSettings(true);
            this.toast('Add an NVIDIA NIM API key first', 'error');
            return;
        }
        input.value = '';
        this.autoGrow();
        try {
            await this.session.run(text);
        } catch (error) {
            if (!(error && error.kind === 'auth')) this.appendError(error.message || String(error));
        }
    }

    runPrompt(prompt) {
        this.open();
        if (!this.settings.apiKey) {
            this.showSettings(true);
            this.toast('Add an NVIDIA NIM API key first', 'error');
            return Promise.reject(new Error('Add an NVIDIA NIM API key first.'));
        }
        if (this.busy) return Promise.reject(new Error('The agent is already running.'));
        return new Promise((resolve, reject) => {
            this.waiters.push({ resolve });
            this.session.run(prompt).catch(error => {
                this.appendError(error.message || String(error));
                this.resolveWaiters('');
                reject(error);
            });
        });
    }

    ask(prompt) {
        return this.runPrompt(String(prompt || ''));
    }

    async clearConversation({ confirm = false } = {}) {
        if (confirm && this.elements.messages.querySelector('.mw-msg, .mw-tool')) {
            const approved = await this.confirm({
                title: 'Clear conversation?',
                message: 'This removes the chat history. Project changes stay in the project.',
                confirmLabel: 'Clear chat',
                danger: true
            });
            if (!approved) return;
        }
        this.session.clear();
    }

    undo() {
        const result = this.bridge.undoLastAction();
        if (result.ok) {
            this.appendNotice(result.undone);
            this.toast(result.undone);
        } else {
            this.toast(result.error || 'Nothing to undo', 'error');
        }
        this.updateUndoButton();
    }

    confirm(request) {
        if (!this.elements.modal) return Promise.resolve(false);
        this.open();
        if (this.modalResolve) {
            this.modalResolve(false);
            this.modalResolve = null;
        }
        return new Promise(resolve => {
            this.modalResolve = resolve;
            this.elements.modalTitle.textContent = request.title || 'Confirm';
            this.elements.modalMessage.textContent = request.message || '';
            this.elements.modalConfirm.textContent = request.confirmLabel || 'Confirm';
            this.elements.modalConfirm.className = `mw-button ${request.danger ? 'mw-danger' : 'mw-primary'}`;
            this.elements.modal.hidden = false;
            this.elements.modalConfirm.focus();
        });
    }

    closeModal(value) {
        if (!this.elements.modal) return;
        this.elements.modal.hidden = true;
        const resolve = this.modalResolve;
        this.modalResolve = null;
        if (resolve) resolve(Boolean(value));
    }

    toast(text, kind = 'info') {
        if (!this.elements.toast) return;
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.elements.toast.textContent = text;
        this.elements.toast.className = `mw-toast${kind === 'error' ? ' mw-toast-error' : ''}`;
        this.elements.toast.hidden = false;
        this.toastTimer = setTimeout(() => {
            if (this.elements.toast) this.elements.toast.hidden = true;
            this.toastTimer = null;
        }, 3800);
    }

    status() {
        return this.session.status();
    }
}
