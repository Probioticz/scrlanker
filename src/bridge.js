import {
    buildAndApply,
    formatDiagnostics,
    languageReference,
    opcodeCallName,
    readTarget
} from './fractch/index.js';
import { diffLines, diffStats } from './util/diff.js';
import { clamp, firstLine, truncate, uid } from './util/text.js';

const CORE_CATEGORIES = new Set([
    'motion', 'looks', 'sound', 'events', 'event', 'control', 'sensing', 'operators', 'operator',
    'data', 'variables', 'procedures', 'argument', 'math', 'text', 'json', 'assets', 'patching', 'colour'
]);

const BUILTIN_EXTENSIONS = [
    ['pen', 'Pen'],
    ['music', 'Music'],
    ['videoSensing', 'Video Sensing'],
    ['text2speech', 'Text to Speech'],
    ['translate', 'Translate'],
    ['makeymakey', 'Makey Makey'],
    ['microbit', 'micro:bit'],
    ['ev3', 'LEGO EV3'],
    ['boost', 'LEGO BOOST'],
    ['wedo2', 'LEGO Education WeDo 2.0'],
    ['gdxfor', 'Go Direct Force & Acceleration'],
    ['patching', 'Patching'],
    ['tw', 'TurboWarp Blocks'],
    ['rotur', 'Rotur Account'],
    ['roturEconomy', 'Rotur Economy'],
    ['roturKeys', 'Rotur Keys'],
    ['roturStatus', 'Rotur Status'],
    ['roturSocial', 'Rotur Social'],
    ['roturShop', 'Rotur Shop'],
    ['roturGroups', 'Rotur Groups'],
    ['roturFiles', 'Rotur Files'],
    ['mistwarpPlayers', 'MistWarp Players'],
    ['mistwarpMultiplayer', 'MistWarp Multiplayer'],
    ['mistwarpData', 'MistWarp Data'],
    ['mistwarpMarketplace', 'MistWarp Marketplace'],
    ['mistwarpInventory', 'MistWarp Inventory']
];

const EMPTY_COSTUME = 'cd21514d0531fdffb22204e0ec5ed84a.svg';

const emptySprite = (name, costumeName = 'costume1') => ({
    objName: name,
    sounds: [],
    costumes: [{
        costumeName,
        baseLayerID: -1,
        baseLayerMD5: EMPTY_COSTUME,
        bitmapResolution: 1,
        rotationCenterX: 0,
        rotationCenterY: 0
    }],
    currentCostumeIndex: 0,
    scratchX: 36,
    scratchY: 28,
    scale: 1,
    direction: 90,
    rotationStyle: 'normal',
    isDraggable: false,
    visible: true,
    spriteInfo: {}
});

const tokenize = value => String(value || '').toLowerCase().match(/[a-z0-9_]+/g) || [];

const suggestLines = (text, needle) => {
    const wanted = new Set(tokenize(needle));
    if (!wanted.size) return [];
    const lines = String(text).split('\n');
    const scored = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue;
        const tokens = new Set(tokenize(line));
        let score = 0;
        for (const token of wanted) if (tokens.has(token)) score++;
        if (score > 0) scored.push({ line: i + 1, text: line.trim(), score });
    }
    scored.sort((a, b) => b.score - a.score || a.line - b.line);
    return scored.slice(0, 3).map(item => `${item.line}: ${item.text.length > 160 ? `${item.text.slice(0, 159)}…` : item.text}`);
};

const sanitizeSvg = svg => String(svg)
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<(iframe|object|embed|link|meta|base|form|input|button|textarea|select)\b[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("|')\s*javascript:[\s\S]*?\2/gi, '')
    .replace(/(href|xlink:href)\s*=\s*javascript:[^\s>]+/gi, '');

const svgSize = svg => {
    const text = String(svg);
    const attr = name => {
        const match = new RegExp(`<svg\\b[^>]*\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(text);
        return match ? match[1] : null;
    };
    const numeric = value => {
        if (!value) return null;
        const match = /^\s*(-?\d+(?:\.\d+)?)/.exec(value);
        return match ? Number(match[1]) : null;
    };
    let width = numeric(attr('width'));
    let height = numeric(attr('height'));
    const viewBox = attr('viewBox');
    if ((!width || !height) && viewBox) {
        const parts = viewBox.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts.every(Number.isFinite)) {
            width = width || parts[2];
            height = height || parts[3];
        }
    }
    return {
        width: width && width > 0 ? width : 100,
        height: height && height > 0 ? height : 100
    };
};

const wavBytes = ({ frequency, duration, waveform, volume, sampleRate = 22050 }) => {
    const count = Math.max(1, Math.round(sampleRate * duration));
    const bytes = new Uint8Array(44 + count * 2);
    const view = new DataView(bytes.buffer);
    const writeString = (offset, value) => {
        for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + count * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, count * 2, true);

    const attack = Math.min(0.01, duration / 4);
    const release = Math.min(0.05, duration / 3);
    for (let i = 0; i < count; i++) {
        const t = i / sampleRate;
        const phase = t * frequency;
        let sample;
        if (waveform === 'square') sample = Math.sin(2 * Math.PI * phase) >= 0 ? 1 : -1;
        else if (waveform === 'triangle') sample = 2 * Math.abs(2 * (phase - Math.floor(phase + 0.5))) - 1;
        else if (waveform === 'saw') sample = 2 * (phase - Math.floor(phase + 0.5));
        else sample = Math.sin(2 * Math.PI * phase);
        const elapsed = i / sampleRate;
        let envelope = 1;
        if (elapsed < attack) envelope = elapsed / attack;
        else if (elapsed > duration - release) envelope = Math.max(0, (duration - elapsed) / release);
        view.setInt16(44 + i * 2, Math.round(clamp(sample * envelope * volume, -1, 1) * 32767), true);
    }
    return bytes;
};

export class ProjectBridge {
    constructor(vm, options = {}) {
        this.vm = vm;
        this.reads = new Map();
        this.undoStack = [];
        this.redoStack = [];
        this.confirmHandler = options.confirmHandler || null;
        this.fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
        this.maxUndo = options.maxUndo || 40;
        this.onChange = options.onChange || null;
        this.lastAppliedAt = 0;
    }

    get runtime() {
        return this.vm.runtime;
    }

    get stage() {
        const stage = this.runtime && this.runtime.getTargetForStage();
        if (!stage) throw new Error('The project has no stage. Load a project first.');
        return stage;
    }

    get extensionManager() {
        return this.vm.extensionManager || (this.runtime && this.runtime.extensionManager);
    }

    resolveTarget(reference) {
        const ref = String(reference ?? '').trim();
        if (!ref || ref === 'stage' || ref === 'Stage' || ref === '@stage') return this.stage;
        const byId = this.runtime.getTargetById(ref);
        if (byId && byId.isOriginal) return byId;
        const byName = this.runtime.getSpriteTargetByName(ref);
        if (byName) return byName;
        const lowered = ref.toLowerCase();
        const targets = this.runtime.targets.filter(target => target.isOriginal && !target.isStage);
        const match = targets.find(target => target.getName().toLowerCase() === lowered);
        if (match) return match;
        const names = targets.map(target => target.getName()).slice(0, 30).join(', ');
        throw new Error(`No sprite named "${ref}". Sprites: ${names || '(none)'}.`);
    }

    targetName(target) {
        return target.isStage ? 'Stage' : target.getName();
    }

    variableSummary(target) {
        const variables = [];
        const lists = [];
        for (const variable of Object.values(target.variables || {})) {
            if (!variable) continue;
            if (variable.type === 'list') {
                const items = Array.isArray(variable.value) ? variable.value : [];
                lists.push({
                    name: variable.name,
                    length: items.length,
                    preview: items.slice(0, 8).map(item => String(item).slice(0, 60))
                });
            } else if (variable.type !== 'broadcast_msg') {
                variables.push({
                    name: variable.name,
                    value: String(variable.value ?? '').slice(0, 200),
                    cloud: Boolean(variable.isCloud)
                });
            }
        }
        variables.sort((a, b) => a.name.localeCompare(b.name));
        lists.sort((a, b) => a.name.localeCompare(b.name));
        return { variables, lists };
    }

    targetSummary(target) {
        const summary = {
            id: target.id,
            name: this.targetName(target),
            isStage: Boolean(target.isStage),
            scriptCount: target.blocks && target.blocks._scripts ? target.blocks._scripts.length : 0,
            costumes: target.getCostumes().map(costume => costume.name),
            sounds: target.getSounds().map(sound => sound.name),
            currentCostume: target.currentCostume,
            ...this.variableSummary(target)
        };
        if (target.isStage) {
            summary.tempo = target.tempo;
            summary.volume = target.volume;
            summary.videoState = target.videoState;
            summary.videoTransparency = target.videoTransparency;
            summary.textToSpeechLanguage = target.textToSpeechLanguage;
        } else {
            summary.x = target.x;
            summary.y = target.y;
            summary.direction = target.direction;
            summary.size = target.size;
            summary.visible = target.visible;
            summary.rotationStyle = target.rotationStyle;
            summary.draggable = target.draggable;
            summary.layerOrder = target.layerOrder;
        }
        return summary;
    }

    loadedExtensionIds() {
        const manager = this.extensionManager;
        const ids = new Set();
        if (manager && manager._loadedExtensions) {
            for (const id of manager._loadedExtensions.keys()) ids.add(id);
        }
        for (const category of this.runtime._blockInfo || []) {
            if (category && category.id && !CORE_CATEGORIES.has(category.id)) ids.add(category.id);
        }
        return Array.from(ids).sort();
    }

    listExtensions() {
        const loaded = new Set(this.loadedExtensionIds());
        const manager = this.extensionManager;
        const available = BUILTIN_EXTENSIONS.map(([id, name]) => ({
            id,
            name,
            loaded: loaded.has(id),
            builtin: manager && typeof manager.isBuiltinExtension === 'function'
                ? manager.isBuiltinExtension(id)
                : true
        }));
        return { loaded: Array.from(loaded), available };
    }

    projectOverview() {
        const targets = this.runtime.targets.filter(target => target.isOriginal);
        const stage = this.stage;
        const sprites = targets.filter(target => !target.isStage).map(target => this.targetSummary(target));
        const loaded = this.loadedExtensionIds();
        const editing = this.vm.editingTarget;
        return {
            stage: this.targetSummary(stage),
            sprites,
            extensions: loaded,
            stageSize: { width: this.runtime.stageWidth, height: this.runtime.stageHeight },
            framerate: this.runtime.frameLoop && this.runtime.frameLoop.fps ? this.runtime.frameLoop.fps : null,
            turbo: Boolean(this.runtime.turboMode),
            compiler: Boolean(this.runtime.compilerOptions && this.runtime.compilerOptions.enabled),
            editingTarget: editing ? this.targetName(editing) : null,
            undoDepth: this.undoStack.length,
            redoDepth: this.redoStack.length,
            hint: 'Costumes, sounds and sprite properties are not in FRACTCH text. Use the asset and sprite tools for those.'
        };
    }

    readScripts(reference) {
        const target = this.resolveTarget(reference);
        const read = readTarget(this.vm, target.id);
        this.reads.set(target.id, read);
        return {
            target: { id: target.id, name: this.targetName(target) },
            revision: read.revision,
            text: read.text,
            lockedScripts: read.lockedScripts.map(item => ({
                topId: item.topId,
                reason: item.reason,
                line: item.line,
                endLine: item.endLine
            })),
            scriptCount: target.blocks && target.blocks._scripts ? target.blocks._scripts.length : 0,
            note: 'Pass this revision as baseRevision when you write or edit. Re-read after any failed write.'
        };
    }

    assertFresh(target, baseRevision) {
        const cached = this.reads.get(target.id);
        if (!cached) {
            throw new Error(`Read ${this.targetName(target)} first with read_target_scripts, then write or edit.`);
        }
        const current = readTarget(this.vm, target.id);
        if (baseRevision && baseRevision !== current.revision) {
            const error = new Error(
                `The project changed since that revision of ${this.targetName(target)}. ` +
                'Read it again with read_target_scripts and retry.'
            );
            error.code = 'STALE_REVISION';
            error.currentRevision = current.revision;
            throw error;
        }
        if (!baseRevision && current.revision !== cached.revision) {
            const error = new Error(
                `The project changed since you read ${this.targetName(target)}. ` +
                'Read it again with read_target_scripts and retry.'
            );
            error.code = 'STALE_REVISION';
            error.currentRevision = current.revision;
            throw error;
        }
        return { cached, current };
    }

    lockedGuard(target, text, lockedScripts) {
        if (!lockedScripts || !lockedScripts.length) return;
        const missing = lockedScripts.filter(item => !String(text).includes(`locked script "${item.topId}"`));
        if (missing.length) {
            throw new Error(
                `${this.targetName(target)} has ${missing.length} script(s) that cannot be shown as FRACTCH text. ` +
                'Keep their `locked script "id";` lines in the text, or edit those scripts in Blocks mode.'
            );
        }
    }

    emitWorkspace(target) {
        try {
            if (this.vm.editingTarget && this.vm.editingTarget.id === target.id &&
                typeof this.vm.emitWorkspaceUpdate === 'function') {
                this.vm.emitWorkspaceUpdate();
            }
            if (this.runtime && typeof this.runtime.requestRedraw === 'function') this.runtime.requestRedraw();
        } catch (error) {
            // A missing workspace is not a reason to fail a project edit.
        }
    }

    pushUndo(entry) {
        this.undoStack.push({ ...entry, time: Date.now() });
        if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
        this.redoStack.length = 0;
        this.lastAppliedAt = Date.now();
        if (this.onChange) this.onChange({ kind: 'undo', depth: this.undoStack.length });
    }

    applyText(target, text, read, options = {}) {
        this.lockedGuard(target, text, read.lockedScripts);
        const built = buildAndApply(this.vm, target.id, text, read, read.lockedScripts);
        if (!built.ok) {
            return {
                ok: false,
                target: { id: target.id, name: this.targetName(target) },
                diagnostics: built.diagnostics,
                error: 'FRACTCH could not build this text. Nothing was applied.',
                formattedDiagnostics: formatDiagnostics(built.diagnostics)
            };
        }

        const after = readTarget(this.vm, target.id);
        this.reads.set(target.id, after);
        this.emitWorkspace(target);

        const beforeText = read.text;
        const diff = diffLines(beforeText, text, { maxLines: 320 });
        const stats = diffStats(beforeText, text);
        this.pushUndo({
            kind: 'scripts',
            targetId: target.id,
            targetName: this.targetName(target),
            previous: built.applied.previous,
            beforeText,
            afterText: text
        });

        const created = built.result.created || {};
        const removed = built.result.removed || {};
        return {
            ok: true,
            target: { id: target.id, name: this.targetName(target) },
            revision: after.revision,
            diagnostics: built.diagnostics,
            summary: {
                scriptsCreated: (created.scripts || []).length,
                scriptsRemoved: (removed.scripts || []).length,
                scriptsChanged: (built.result.changed || []).length,
                scriptsUnchanged: (built.result.unchangedScripts || []).length,
                variablesCreated: (created.variables || []).length,
                variablesRemoved: (removed.variables || []).length,
                listsCreated: (created.lists || []).length,
                listsRemoved: (removed.lists || []).length,
                commentsCreated: (created.comments || []).length,
                commentsRemoved: (removed.comments || []).length
            },
            diff: diff || '(no text change)',
            diffStats: stats,
            note: 'Applied to the live project. Use undo_last_action if this was wrong.'
        };
    }

    writeScripts(reference, text, options = {}) {
        const target = this.resolveTarget(reference);
        const { cached } = this.assertFresh(target, options.baseRevision);
        if (typeof text !== 'string') throw new Error('text must be a string.');
        if (text.length > 500000) throw new Error('The script text is too large (over 500,000 characters).');
        return this.applyText(target, text, cached, options);
    }

    editScripts(reference, edits, options = {}) {
        const target = this.resolveTarget(reference);
        const { cached } = this.assertFresh(target, options.baseRevision);
        if (!Array.isArray(edits) || !edits.length) throw new Error('edits must be a non-empty array.');
        let text = cached.text;
        const applied = [];
        for (const edit of edits) {
            const find = String(edit && edit.find || '');
            const replace = String((edit && edit.replace) ?? '');
            if (!find) throw new Error('Every edit needs a non-empty find string.');
            const occurrences = text.split(find).length - 1;
            if (occurrences === 0) {
                const suggestions = suggestLines(text, find);
                throw new Error(
                    `Could not find this text in ${this.targetName(target)}:\n${truncate(find, 800)}` +
                    (suggestions.length ? `\n\nClosest lines:\n${suggestions.join('\n')}` : '')
                );
            }
            if (occurrences > 1 && !edit.all) {
                throw new Error(
                    `That find string appears ${occurrences} times in ${this.targetName(target)}. ` +
                    'Include more surrounding context, or set "all": true to replace every occurrence.'
                );
            }
            text = edit.all ? text.split(find).join(replace) : text.replace(find, () => replace);
            applied.push({ find: firstLine(find, 100), replacements: edit.all ? occurrences : 1 });
        }
        const result = this.applyText(target, text, cached, options);
        return { ...result, editsApplied: applied };
    }

    undoLastAction() {
        const entry = this.undoStack.pop();
        if (!entry) return { ok: false, error: 'There is nothing to undo.' };
        if (entry.kind === 'scripts') {
            const result = this.vm.replaceTargetScripts(entry.targetId, { restore: entry.previous });
            this.reads.delete(entry.targetId);
            const target = this.runtime.getTargetById(entry.targetId);
            if (target) this.emitWorkspace(target);
            this.redoStack.push({
                kind: 'scripts',
                targetId: entry.targetId,
                targetName: entry.targetName,
                previous: result.previous,
                beforeText: entry.afterText,
                afterText: entry.beforeText
            });
            return {
                ok: true,
                undone: `Restored the previous scripts of ${entry.targetName}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'created-sprite') {
            const restore = this.vm.deleteSprite(entry.targetId);
            this.reads.clear();
            this.redoStack.push({ kind: 'sprite', targetId: entry.targetId, name: entry.name, restore });
            return {
                ok: true,
                undone: `Deleted ${entry.name}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'sprite') {
            entry.restore();
            this.reads.clear();
            this.redoStack.push({ kind: 'created-sprite', targetId: entry.targetId, name: entry.name });
            return {
                ok: true,
                undone: `Restored ${entry.name}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'rename') {
            this.vm.renameSprite(entry.targetId, entry.oldName);
            this.reads.delete(entry.targetId);
            this.redoStack.push({
                kind: 'rename',
                targetId: entry.targetId,
                oldName: entry.newName,
                newName: entry.oldName
            });
            return {
                ok: true,
                undone: `Renamed ${entry.newName} back to ${entry.oldName}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        return { ok: false, error: `Cannot undo ${entry.kind}.` };
    }

    redoLastAction() {
        const entry = this.redoStack.pop();
        if (!entry) return { ok: false, error: 'There is nothing to redo.' };
        if (entry.kind === 'scripts') {
            const result = this.vm.replaceTargetScripts(entry.targetId, { restore: entry.previous });
            this.reads.delete(entry.targetId);
            const target = this.runtime.getTargetById(entry.targetId);
            if (target) this.emitWorkspace(target);
            this.undoStack.push({
                kind: 'scripts',
                targetId: entry.targetId,
                targetName: entry.targetName,
                previous: result.previous,
                beforeText: entry.afterText,
                afterText: entry.beforeText
            });
            return {
                ok: true,
                redone: `Reapplied the scripts of ${entry.targetName}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'sprite' && typeof entry.restore === 'function') {
            entry.restore();
            this.reads.clear();
            this.undoStack.push({ kind: 'created-sprite', targetId: entry.targetId, name: entry.name });
            return {
                ok: true,
                redone: `Restored ${entry.name}.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'created-sprite') {
            const restore = this.vm.deleteSprite(entry.targetId);
            this.reads.clear();
            this.undoStack.push({ kind: 'sprite', targetId: entry.targetId, name: entry.name, restore });
            return {
                ok: true,
                redone: `Deleted ${entry.name} again.`,
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        if (entry.kind === 'rename') {
            this.vm.renameSprite(entry.targetId, entry.oldName);
            this.reads.delete(entry.targetId);
            this.undoStack.push({
                kind: 'rename',
                targetId: entry.targetId,
                oldName: entry.newName,
                newName: entry.oldName
            });
            return {
                ok: true,
                redone: 'Renamed the sprite again.',
                undoDepth: this.undoStack.length,
                redoDepth: this.redoStack.length
            };
        }
        return { ok: false, error: `Cannot redo ${entry.kind}.` };
    }

    async confirm(request) {
        if (!this.confirmHandler) return false;
        try {
            return Boolean(await this.confirmHandler(request));
        } catch (error) {
            return false;
        }
    }

    async createSprite(name) {
        const clean = String(name || '').trim();
        if (!clean) throw new Error('A sprite name is required.');
        if (clean.length > 100) throw new Error('Sprite names must be 100 characters or fewer.');
        if (clean.toLowerCase() === 'stage') throw new Error('The Stage already exists and cannot be created.');
        const before = new Set(this.runtime.targets.map(target => target.id));
        await this.vm.addSprite(JSON.stringify(emptySprite(clean)));
        const created = this.runtime.targets.find(target => target.isOriginal && !before.has(target.id));
        if (!created) throw new Error('MistWarp did not create the sprite.');
        let actualName = created.getName();
        if (actualName !== clean) {
            this.vm.renameSprite(created.id, clean);
            actualName = created.getName();
        }
        this.vm.setEditingTarget(created.id);
        this.reads.delete(created.id);
        const read = this.readScripts(created.id);
        this.pushUndo({ kind: 'created-sprite', targetId: created.id, name: actualName });
        return {
            ok: true,
            target: { id: created.id, name: actualName },
            revision: read.revision,
            scripts: read.text,
            note: 'The new sprite is selected. Write its scripts with write_target_scripts or edit_target_scripts.'
        };
    }

    renameSprite(reference, name) {
        const target = this.resolveTarget(reference);
        if (target.isStage) throw new Error('The Stage cannot be renamed.');
        const clean = String(name || '').trim();
        if (!clean) throw new Error('A new name is required.');
        const oldName = target.getName();
        this.vm.renameSprite(target.id, clean);
        this.reads.delete(target.id);
        this.pushUndo({ kind: 'rename', targetId: target.id, oldName, newName: target.getName() });
        return { ok: true, target: { id: target.id, name: target.getName() }, renamedFrom: oldName };
    }

    async duplicateSprite(reference) {
        const target = this.resolveTarget(reference);
        if (target.isStage) throw new Error('The Stage cannot be duplicated.');
        const before = new Set(this.runtime.targets.map(item => item.id));
        await this.vm.duplicateSprite(target.id);
        const created = this.runtime.targets.find(item => item.isOriginal && !before.has(item.id));
        if (!created) throw new Error('MistWarp did not duplicate the sprite.');
        this.reads.delete(created.id);
        const read = this.readScripts(created.id);
        return {
            ok: true,
            source: { id: target.id, name: this.targetName(target) },
            target: { id: created.id, name: this.targetName(created) },
            revision: read.revision
        };
    }

    async deleteSprite(reference) {
        const target = this.resolveTarget(reference);
        if (target.isStage) throw new Error('The Stage cannot be deleted.');
        const name = this.targetName(target);
        const approved = await this.confirm({
            title: 'Delete sprite?',
            message: `Delete "${name}" and all of its scripts, costumes and sounds?`,
            confirmLabel: 'Delete sprite',
            danger: true
        });
        if (!approved) return { ok: false, error: `The user declined to delete "${name}".` };
        const restore = this.vm.deleteSprite(target.id);
        this.reads.delete(target.id);
        this.undoStack.push({ kind: 'sprite', targetId: target.id, name, restore, time: Date.now() });
        this.redoStack.length = 0;
        return { ok: true, deleted: { id: target.id, name }, undoDepth: this.undoStack.length };
    }

    setSpriteProperties(reference, properties) {
        const target = this.resolveTarget(reference);
        const props = properties || {};
        if (target.isStage) {
            if (typeof props.tempo !== 'undefined') target.tempo = clamp(Number(props.tempo) || 60, 20, 500);
            if (typeof props.volume !== 'undefined') target.volume = clamp(Number(props.volume) || 0, 0, 100);
            if (typeof props.videoState !== 'undefined') {
                if (!['on', 'off', 'on-flipped'].includes(props.videoState)) {
                    throw new Error('videoState must be "on", "off" or "on-flipped".');
                }
                target.videoState = props.videoState;
            }
            if (typeof props.videoTransparency !== 'undefined') {
                target.videoTransparency = clamp(Number(props.videoTransparency) || 0, 0, 100);
            }
            if (typeof props.textToSpeechLanguage !== 'undefined') {
                target.textToSpeechLanguage = props.textToSpeechLanguage || null;
            }
        } else {
            const x = typeof props.x === 'number' ? props.x : target.x;
            const y = typeof props.y === 'number' ? props.y : target.y;
            if (typeof props.x === 'number' || typeof props.y === 'number') {
                if (typeof target.setXY === 'function') target.setXY(x, y);
                else {
                    target.x = x;
                    target.y = y;
                }
            }
            if (typeof props.direction === 'number') {
                if (typeof target.setDirection === 'function') target.setDirection(props.direction);
                else target.direction = props.direction;
            }
            if (typeof props.size === 'number') {
                if (typeof target.setSize === 'function') target.setSize(clamp(props.size, 1, 1000));
                else target.size = clamp(props.size, 1, 1000);
            }
            if (typeof props.visible === 'boolean') {
                if (typeof target.setVisible === 'function') target.setVisible(props.visible);
                else target.visible = props.visible;
            }
            if (typeof props.rotationStyle !== 'undefined') {
                const style = String(props.rotationStyle);
                if (!['all around', 'left-right', "don't rotate"].includes(style)) {
                    throw new Error('rotationStyle must be "all around", "left-right" or "don\'t rotate".');
                }
                target.rotationStyle = style;
            }
            if (typeof props.draggable === 'boolean') {
                if (typeof target.setDraggable === 'function') target.setDraggable(props.draggable);
                else target.draggable = props.draggable;
            }
            if (typeof props.volume !== 'undefined') target.volume = clamp(Number(props.volume) || 0, 0, 100);
        }
        if (this.runtime && typeof this.runtime.emitProjectChanged === 'function') {
            this.runtime.emitProjectChanged();
        }
        return { ok: true, target: this.targetSummary(target) };
    }

    async addCostumeSvg(reference, name, svg, options = {}) {
        const target = this.resolveTarget(reference);
        const cleanName = String(name || 'costume').trim() || 'costume';
        const source = String(svg || '');
        if (!/<svg\b/i.test(source)) throw new Error('svg must contain an <svg> element.');
        if (source.length > 2000000) throw new Error('The SVG is too large (over 2 MB).');
        const sanitized = sanitizeSvg(source);
        const size = svgSize(sanitized);
        const centerX = typeof options.centerX === 'number' ? options.centerX : size.width / 2;
        const centerY = typeof options.centerY === 'number' ? options.centerY : size.height / 2;
        const storage = this.runtime.storage;
        if (!storage) throw new Error('MistWarp storage is not attached.');
        const bytes = new TextEncoder().encode(sanitized);
        const asset = storage.createAsset(
            storage.AssetType.ImageVector,
            storage.DataFormat.SVG,
            bytes,
            null,
            true
        );
        const md5ext = `${asset.assetId}.svg`;
        const costume = {
            name: cleanName,
            md5: md5ext,
            dataFormat: 'svg',
            asset,
            rotationCenterX: centerX,
            rotationCenterY: centerY,
            bitmapResolution: 1,
            skinId: null
        };
        if (target.isStage) await this.vm.addBackdrop(md5ext, costume);
        else await this.vm.addCostume(md5ext, costume, target.id);
        return {
            ok: true,
            target: { id: target.id, name: this.targetName(target) },
            costume: { name: cleanName, md5: md5ext, width: size.width, height: size.height },
            note: 'SVG was sanitized before adding.'
        };
    }

    async addCostumeFromUrl(reference, name, url, options = {}) {
        const target = this.resolveTarget(reference);
        const cleanName = String(name || 'costume').trim() || 'costume';
        if (!this.fetchImpl) throw new Error('This browser has no fetch available.');
        const response = await this.fetchImpl(String(url));
        if (!response || !response.ok) {
            throw new Error(`Could not download ${url} (${response ? response.status : 'no response'}).`);
        }
        const contentType = String(response.headers && response.headers.get('content-type') || '').toLowerCase();
        const buffer = await response.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        if (contentType.includes('svg') || /\.svg($|\?)/i.test(String(url))) {
            const text = new TextDecoder().decode(bytes);
            return this.addCostumeSvg(target.id, cleanName, text, options);
        }
        const isPng = contentType.includes('png') || /\.png($|\?)/i.test(String(url));
        const isJpeg = contentType.includes('jpeg') || contentType.includes('jpg') || /\.jpe?g($|\?)/i.test(String(url));
        if (!isPng && !isJpeg) {
            throw new Error('Only SVG, PNG and JPEG images can be added. Generate an SVG instead.');
        }
        const format = isPng ? 'png' : 'jpg';
        const storage = this.runtime.storage;
        const asset = storage.createAsset(
            storage.AssetType.ImageBitmap,
            isPng ? storage.DataFormat.PNG : storage.DataFormat.JPG,
            bytes,
            null,
            true
        );
        const md5ext = `${asset.assetId}.${format}`;
        let width = 100;
        let height = 100;
        if (typeof createImageBitmap === 'function') {
            try {
                const bitmap = await createImageBitmap(new Blob([bytes], { type: isPng ? 'image/png' : 'image/jpeg' }));
                width = bitmap.width;
                height = bitmap.height;
                if (typeof bitmap.close === 'function') bitmap.close();
            } catch (error) {
                // Keep the default size when the browser cannot decode the image.
            }
        }
        const costume = {
            name: cleanName,
            md5: md5ext,
            dataFormat: format,
            asset,
            rotationCenterX: width / 2,
            rotationCenterY: height / 2,
            bitmapResolution: 1,
            skinId: null
        };
        if (target.isStage) await this.vm.addBackdrop(md5ext, costume);
        else await this.vm.addCostume(md5ext, costume, target.id);
        return {
            ok: true,
            target: { id: target.id, name: this.targetName(target) },
            costume: { name: cleanName, md5: md5ext, width, height }
        };
    }

    async addToneSound(reference, name, options = {}) {
        const target = this.resolveTarget(reference);
        const cleanName = String(name || 'tone').trim() || 'tone';
        const frequency = clamp(Number(options.frequency) || 440, 20, 20000);
        const duration = clamp(Number(options.duration) || 0.5, 0.05, 10);
        const volume = clamp(typeof options.volume === 'number' ? options.volume : 0.6, 0, 1);
        const waveform = ['sine', 'square', 'triangle', 'saw'].includes(options.waveform)
            ? options.waveform
            : 'sine';
        const sampleRate = 22050;
        const bytes = wavBytes({ frequency, duration, waveform, volume, sampleRate });
        const storage = this.runtime.storage;
        if (!storage) throw new Error('MistWarp storage is not attached.');
        const asset = storage.createAsset(
            storage.AssetType.Sound,
            storage.DataFormat.WAV,
            bytes,
            null,
            true
        );
        const sound = {
            format: '',
            dataFormat: 'wav',
            rate: sampleRate,
            sampleCount: Math.round(sampleRate * duration),
            asset,
            assetId: asset.assetId,
            md5: `${asset.assetId}.wav`,
            name: cleanName
        };
        await this.vm.addSound(sound, target.id);
        return {
            ok: true,
            target: { id: target.id, name: this.targetName(target) },
            sound: { name: cleanName, duration, frequency, waveform }
        };
    }

    setVariable(reference, name, value, scope = 'auto') {
        const target = this.resolveTarget(reference);
        const cleanName = String(name || '').trim();
        if (!cleanName) throw new Error('A variable name is required.');
        const owner = scope === 'local' && !target.isStage ? target : this.stage;
        if (scope === 'local' && target.isStage) throw new Error('Stage variables are global.');
        let variable = owner.lookupVariableByNameAndType(cleanName, '');
        let created = false;
        if (!variable) {
            const Variable = this.vm.exports && this.vm.exports.Variable;
            if (!Variable) throw new Error('MistWarp did not expose the Variable class.');
            variable = new Variable(uid(), cleanName, Variable.SCALAR_TYPE, false);
            variable.value = value;
            owner.installVariable(variable, variable.id);
            created = true;
        } else {
            variable.value = value;
        }
        if (variable.isCloud && this.runtime.ioDevices && this.runtime.ioDevices.cloud) {
            this.runtime.ioDevices.cloud.requestUpdateVariable(variable.name, variable.value);
        }
        this.reads.delete(owner.id);
        if (owner !== target) this.reads.delete(target.id);
        if (typeof this.runtime.emitProjectChanged === 'function') this.runtime.emitProjectChanged();
        return {
            ok: true,
            variable: { name: variable.name, value: variable.value, scope: owner.isStage ? 'global' : 'local' },
            created,
            target: { id: owner.id, name: this.targetName(owner) }
        };
    }

    setList(reference, name, items, scope = 'auto') {
        const target = this.resolveTarget(reference);
        const cleanName = String(name || '').trim();
        if (!cleanName) throw new Error('A list name is required.');
        if (!Array.isArray(items)) throw new Error('items must be an array.');
        const owner = scope === 'local' && !target.isStage ? target : this.stage;
        if (scope === 'local' && target.isStage) throw new Error('Stage lists are global.');
        let variable = owner.lookupVariableByNameAndType(cleanName, 'list');
        let created = false;
        if (!variable) {
            const Variable = this.vm.exports && this.vm.exports.Variable;
            if (!Variable) throw new Error('MistWarp did not expose the Variable class.');
            variable = new Variable(uid(), cleanName, Variable.LIST_TYPE, false);
            variable.value = items.map(item => String(item));
            owner.installVariable(variable, variable.id);
            created = true;
        } else {
            variable.value = items.map(item => String(item));
        }
        this.reads.delete(owner.id);
        if (owner !== target) this.reads.delete(target.id);
        if (typeof this.runtime.emitProjectChanged === 'function') this.runtime.emitProjectChanged();
        return {
            ok: true,
            list: { name: variable.name, length: variable.value.length, scope: owner.isStage ? 'global' : 'local' },
            created,
            target: { id: owner.id, name: this.targetName(owner) }
        };
    }

    addExtension(id) {
        const extensionId = String(id || '').trim();
        if (!extensionId) throw new Error('An extension id is required.');
        const manager = this.extensionManager;
        if (!manager) throw new Error('MistWarp has no extension manager.');
        if (typeof manager.isBuiltinExtension === 'function' && !manager.isBuiltinExtension(extensionId)) {
            throw new Error(
                `"${extensionId}" is not a built-in MistWarp extension. ` +
                `Available ids: ${BUILTIN_EXTENSIONS.map(item => item[0]).join(', ')}.`
            );
        }
        if (typeof manager.isExtensionLoaded === 'function' && manager.isExtensionLoaded(extensionId)) {
            return { ok: true, alreadyLoaded: true, loaded: this.loadedExtensionIds() };
        }
        manager.loadExtensionIdSync(extensionId);
        this.reads.clear();
        if (typeof this.runtime.emitProjectChanged === 'function') this.runtime.emitProjectChanged();
        return {
            ok: true,
            loaded: this.loadedExtensionIds(),
            note: 'Add blocks from this extension to FRACTCH text so MistWarp saves the extension with the project.'
        };
    }

    setProjectOptions(options = {}) {
        if (options.stageSize && typeof options.stageSize === 'object') {
            const width = Number(options.stageSize.width);
            const height = Number(options.stageSize.height);
            if (Number.isFinite(width) && Number.isFinite(height)) {
                this.vm.setStageSize(clamp(width, 240, 1920), clamp(height, 180, 1080));
            }
        }
        if (typeof options.framerate !== 'undefined') this.vm.setFramerate(clamp(Number(options.framerate) || 30, 1, 250));
        if (typeof options.turbo === 'boolean') this.vm.setTurboMode(options.turbo);
        if (typeof options.interpolation === 'boolean') this.vm.setInterpolation(options.interpolation);
        if (typeof options.compiler === 'boolean') this.vm.setCompilerOptions({ enabled: options.compiler });
        if (options.runtime && typeof options.runtime === 'object') this.vm.setRuntimeOptions(options.runtime);
        return {
            ok: true,
            stageSize: { width: this.runtime.stageWidth, height: this.runtime.stageHeight },
            turbo: Boolean(this.runtime.turboMode),
            compiler: Boolean(this.runtime.compilerOptions && this.runtime.compilerOptions.enabled)
        };
    }

    runProject() {
        this.vm.greenFlag();
        return { ok: true, running: true };
    }

    stopProject() {
        this.vm.stopAll();
        return { ok: true, running: false };
    }

    openTarget(reference) {
        const target = this.resolveTarget(reference);
        this.vm.setEditingTarget(target.id);
        return { ok: true, target: { id: target.id, name: this.targetName(target) } };
    }

    undoStatus() {
        return {
            undoDepth: this.undoStack.length,
            redoDepth: this.redoStack.length,
            undo: this.undoStack.slice(-5).reverse().map(item => ({
                kind: item.kind,
                target: item.targetName || item.name || null,
                at: item.time
            })),
            redo: this.redoStack.slice(-5).reverse().map(item => ({
                kind: item.kind,
                target: item.targetName || item.name || null
            }))
        };
    }

    blockReference(context, query, extension) {
        const q = String(query || '').trim().toLowerCase();
        const extFilter = String(extension || '').trim();
        const results = [];
        const push = entry => {
            if (results.length >= 80) return;
            const haystack = `${entry.name} ${entry.opcode} ${entry.usage || ''} ${entry.text || ''}`.toLowerCase();
            if (q && !haystack.includes(q)) return;
            results.push(entry);
        };

        for (const entry of this.languageReference()) {
            if (extFilter) continue;
            push({
                name: entry.name,
                kind: entry.kind,
                opcode: entry.opcode,
                usage: entry.example || `${entry.name}${entry.args && entry.args.length ? `(${entry.args.join(', ')})` : ''}`,
                args: entry.args || []
            });
        }

        const signatures = context && context.extensionSignatures ? context.extensionSignatures : {};
        for (const [extensionId, signature] of Object.entries(signatures)) {
            if (extFilter && extensionId !== extFilter) continue;
            for (const block of signature.blocks || []) {
                const call = opcodeCallName(extensionId, block.opcode);
                const args = (block.arguments || []).map(arg => `${arg.name}: <${arg.type || 'value'}>`);
                push({
                    name: call,
                    kind: block.blockType || 'extension',
                    opcode: block.opcode,
                    text: block.text,
                    usage: `${call}${args.length ? `(${args.join(', ')})` : ''}`,
                    args: block.arguments || [],
                    extension: extensionId,
                    menus: signature.menus || {}
                });
            }
        }

        if (!q && !extFilter) {
            return {
                total: results.length,
                results: results.slice(0, 80),
                note: 'Pass a query to search block names, opcodes or descriptions.'
            };
        }
        return { total: results.length, results };
    }

    languageReference() {
        if (!this._languageReference) this._languageReference = languageReference();
        return this._languageReference;
    }
}
