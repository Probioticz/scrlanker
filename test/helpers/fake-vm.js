const clone = value => JSON.parse(JSON.stringify(value));

class FakeVariable {
    static SCALAR_TYPE = '';
    static LIST_TYPE = 'list';
    static BROADCAST_MESSAGE_TYPE = 'broadcast_msg';

    constructor(id, name, type, isCloud) {
        this.id = id;
        this.name = name;
        this.type = type;
        this.isCloud = Boolean(isCloud);
        this.value = type === 'list' ? [] : 0;
    }
}

class FakeTarget {
    constructor({ id, name, isStage = false }) {
        this.id = id;
        this.name = name;
        this.isStage = isStage;
        this.isOriginal = true;
        this.blocks = {};
        this.comments = {};
        this.variables = {};
        this.lists = {};
        this.broadcasts = {};
        this.costumes = [{ name: isStage ? 'backdrop1' : 'costume1' }];
        this.sounds = [];
        this.currentCostume = 0;
        this.volume = 100;
        this.blocksRevision = 1;
        this.declRevision = 1;
        this._scripts = [];
        if (isStage) {
            this.tempo = 60;
            this.videoState = 'off';
            this.videoTransparency = 50;
            this.textToSpeechLanguage = null;
        } else {
            this.x = 0;
            this.y = 0;
            this.direction = 90;
            this.size = 100;
            this.visible = true;
            this.rotationStyle = 'all around';
            this.draggable = false;
            this.layerOrder = 1;
        }
    }

    getName() {
        return this.name;
    }

    getCostumes() {
        return this.costumes;
    }

    getSounds() {
        return this.sounds;
    }

    lookupVariableByNameAndType(name, type) {
        return Object.values(this.variables).find(variable =>
            variable.name === name && (variable.type || '') === (type || '')
        ) || null;
    }

    installVariable(variable, id) {
        this.variables[id || variable.id] = variable;
        this.bumpDeclRevision();
    }

    deleteVariable(id) {
        delete this.variables[id];
        this.bumpDeclRevision();
    }

    bumpDeclRevision() {
        this.declRevision++;
    }

    setXY(x, y) {
        this.x = x;
        this.y = y;
    }

    setDirection(direction) {
        this.direction = direction;
    }

    setSize(size) {
        this.size = size;
    }

    setVisible(visible) {
        this.visible = visible;
    }

    setDraggable(draggable) {
        this.draggable = draggable;
    }
}

class FakeStorage {
    constructor() {
        this.AssetType = {
            ImageVector: 'ImageVector',
            ImageBitmap: 'ImageBitmap',
            Sound: 'Sound',
            Project: 'Project'
        };
        this.DataFormat = {
            SVG: 'svg',
            PNG: 'png',
            JPG: 'jpg',
            WAV: 'wav'
        };
        this.defaultAssetId = { Sound: 'defaultSound' };
        this.counter = 0;
        this.assets = new Map();
    }

    createAsset(assetType, dataFormat, data, assetId) {
        const id = assetId || `asset${++this.counter}`;
        const asset = { assetId: id, assetType, dataFormat, data };
        this.assets.set(id, asset);
        return asset;
    }

    get(id) {
        return this.assets.get(id) || null;
    }

    load(assetType, id) {
        return Promise.resolve(this.get(id));
    }
}

class FakeExtensionManager {
    constructor(runtime) {
        this.runtime = runtime;
        this._loadedExtensions = new Map();
        this.builtins = new Set([
            'pen', 'music', 'videoSensing', 'text2speech', 'translate', 'makeymakey',
            'microbit', 'ev3', 'boost', 'wedo2', 'gdxfor', 'patching', 'tw'
        ]);
    }

    isBuiltinExtension(id) {
        return this.builtins.has(id);
    }

    isExtensionLoaded(id) {
        return this._loadedExtensions.has(id);
    }

    loadExtensionIdSync(id) {
        if (!this.isBuiltinExtension(id) || this.isExtensionLoaded(id)) return;
        this._loadedExtensions.set(id, id);
        this.runtime._blockInfo.push({
            id,
            blocks: [{
                info: {
                    opcode: `${id}_demo`,
                    blockType: 'command',
                    text: 'demo [A]',
                    arguments: { A: { type: 'string' } }
                },
                json: {}
            }],
            menuInfo: {}
        });
    }

    getExtensionURLs() {
        return {};
    }
}

const collectSubtree = (blocks, rootId, into) => {
    const pending = [rootId];
    while (pending.length) {
        const id = pending.pop();
        if (!id || Object.prototype.hasOwnProperty.call(into, id)) continue;
        const block = blocks[id];
        if (!block) continue;
        into[id] = clone(block);
        if (block.next) pending.push(block.next);
        for (const name of Object.keys(block.inputs || {})) {
            const input = block.inputs[name];
            pending.push(input.block, input.shadow);
        }
        if (Array.isArray(block.obscuredHeadShadows)) pending.push(...block.obscuredHeadShadows);
    }
};

const serializeTarget = target => {
    const variables = {};
    const lists = {};
    const broadcasts = {};
    for (const variable of Object.values(target.variables)) {
        if (variable.type === 'list') lists[variable.id] = [variable.name, clone(variable.value || [])];
        else if (variable.type === 'broadcast_msg') broadcasts[variable.id] = variable.name;
        else variables[variable.id] = variable.isCloud
            ? [variable.name, variable.value, true]
            : [variable.name, variable.value];
    }
    return {
        id: target.id,
        name: target.isStage ? 'Stage' : target.name,
        isStage: target.isStage,
        changeKey: `${target.blocksRevision}:${target.declRevision}`,
        blocksRevision: target.blocksRevision,
        declRevision: target.declRevision,
        variables,
        lists,
        broadcasts,
        keptLists: {},
        blocks: clone(target.blocks),
        comments: clone(target.comments),
        primitiveIds: {},
        obscuredShadows: {},
        monitors: [],
        costumes: target.costumes.map(costume => ({ name: costume.name })),
        sounds: target.sounds.map(sound => ({ name: sound.name }))
    };
};

const snapshot = target => ({
    blocks: clone(target.blocks),
    comments: clone(target.comments),
    variables: clone(target.variables),
    lists: clone(target.lists),
    broadcasts: clone(target.broadcasts),
    scripts: target._scripts.slice(),
    blocksRevision: target.blocksRevision,
    declRevision: target.declRevision
});

const restore = (target, snap) => {
    target.blocks = clone(snap.blocks);
    target.comments = clone(snap.comments);
    target.variables = clone(snap.variables);
    target.lists = clone(snap.lists);
    target.broadcasts = clone(snap.broadcasts);
    target._scripts = snap.scripts.slice();
    target.blocksRevision = snap.blocksRevision;
    target.declRevision = snap.declRevision;
};

export class FakeVM {
    constructor() {
        const stage = new FakeTarget({ id: 'stage', name: 'Stage', isStage: true });
        const sprite = new FakeTarget({ id: 'sprite1', name: 'Sprite1' });
        this._generation = 1;
        this._extSignatures = {};
        this._spriteCounter = 1;
        this.workspaceUpdates = 0;
        this.greenFlags = 0;
        this.stops = 0;
        this.runtime = {
            targets: [stage, sprite],
            getTargetForStage: () => stage,
            getTargetById: id => this.runtime.targets.find(target => target.id === id) || null,
            getSpriteTargetByName: name => this.runtime.targets.find(target =>
                !target.isStage && target.name === name
            ) || null,
            _blockInfo: [],
            stageWidth: 480,
            stageHeight: 360,
            frameLoop: { fps: 30 },
            turboMode: false,
            compilerOptions: { enabled: true },
            storage: new FakeStorage(),
            emitProjectChanged: () => {},
            requestRedraw: () => {},
            getMonitorState: () => new Map(),
            ioDevices: { cloud: { requestUpdateVariable: () => {} } }
        };
        this.extensionManager = new FakeExtensionManager(this.runtime);
        this.runtime.extensionManager = this.extensionManager;
        this.editingTarget = sprite;
        this.exports = { Variable: FakeVariable };
    }

    extensionSignatures() {
        const signatures = {};
        for (const category of this.runtime._blockInfo) {
            signatures[category.id] = {
                blocks: (category.blocks || []).map(block => ({
                    opcode: block.info.opcode,
                    blockType: block.info.blockType,
                    text: block.info.text,
                    branchCount: 0,
                    arguments: Object.entries(block.info.arguments || {}).map(([name, info]) => ({
                        name,
                        type: info.type,
                        menu: info.menu || null
                    }))
                })),
                menus: category.menuInfo || {}
            };
        }
        return signatures;
    }

    getFractchContext(targetId) {
        const targets = targetId
            ? [this.runtime.getTargetById(targetId)].filter(Boolean)
            : this.runtime.targets.filter(target => target.isOriginal);
        this._extSignatures = this.extensionSignatures();
        return {
            generation: this._generation,
            extensionSignatureHash: JSON.stringify(this._extSignatures),
            extensionSignatures: this._extSignatures,
            targets: targets.map(serializeTarget)
        };
    }

    replaceTargetScripts(targetId, change) {
        const target = this.runtime.getTargetById(targetId);
        if (!target) throw new Error(`No target with id ${targetId}`);
        const before = snapshot(target);
        if (change && change.restore) {
            restore(target, change.restore);
            return { previous: before };
        }
        const kept = new Set(change && change.keepScripts || []);
        const next = {};
        for (const topId of kept) collectSubtree(target.blocks, topId, next);
        Object.assign(next, clone(change && change.blocks || {}));
        target.blocks = next;
        target._scripts = Object.keys(next).filter(id => !next[id].parent);
        target.comments = clone(change && change.comments || {});
        const variables = change && change.variables || {};
        for (const create of variables.create || []) {
            const owner = create.scope === 'stage' ? this.runtime.getTargetForStage() : target;
            const variable = new FakeVariable(create.id, create.name, create.type || '', create.isCloud);
            variable.value = create.value;
            owner.variables[create.id] = variable;
            owner.bumpDeclRevision();
        }
        for (const id of variables.delete || []) {
            for (const owner of [target, this.runtime.getTargetForStage()]) {
                if (owner.variables[id]) {
                    delete owner.variables[id];
                    owner.bumpDeclRevision();
                }
            }
        }
        for (const [id, value] of Object.entries(variables.set || {})) {
            for (const owner of [target, this.runtime.getTargetForStage()]) {
                if (owner.variables[id]) owner.variables[id].value = value;
            }
        }
        target.blocksRevision++;
        target.bumpDeclRevision();
        return { previous: before };
    }

    emitWorkspaceUpdate() {
        this.workspaceUpdates++;
    }

    setEditingTarget(id) {
        const target = this.runtime.getTargetById(id);
        if (target) this.editingTarget = target;
    }

    addSprite(json) {
        const data = typeof json === 'string' ? JSON.parse(json) : json;
        const name = data.objName || `Sprite${++this._spriteCounter}`;
        const target = new FakeTarget({ id: `sprite${++this._spriteCounter}`, name });
        target.costumes = (data.costumes || []).map(costume => ({
            name: costume.costumeName || costume.name || 'costume1'
        }));
        this.runtime.targets.push(target);
        this.editingTarget = target;
        return Promise.resolve();
    }

    renameSprite(id, name) {
        const target = this.runtime.getTargetById(id);
        if (target) target.name = name;
    }

    deleteSprite(id) {
        const target = this.runtime.getTargetById(id);
        if (!target) return null;
        const index = this.runtime.targets.indexOf(target);
        this.runtime.targets.splice(index, 1);
        if (this.editingTarget === target) this.editingTarget = this.runtime.getTargetForStage();
        return () => {
            this.runtime.targets.splice(index, 0, target);
        };
    }

    duplicateSprite(id) {
        const source = this.runtime.getTargetById(id);
        if (!source) return Promise.reject(new Error('No sprite'));
        const copy = new FakeTarget({ id: `sprite${++this._spriteCounter}`, name: `${source.name} copy` });
        copy.blocks = clone(source.blocks);
        copy.comments = clone(source.comments);
        copy.variables = clone(source.variables);
        copy.costumes = clone(source.costumes);
        this.runtime.targets.push(copy);
        return Promise.resolve();
    }

    addCostume(md5ext, costume, targetId) {
        const target = this.runtime.getTargetById(targetId);
        if (target) target.costumes.push({ ...costume, md5: md5ext });
        return Promise.resolve();
    }

    addBackdrop(md5ext, costume) {
        const stage = this.runtime.getTargetForStage();
        stage.costumes.push({ ...costume, md5: md5ext });
        return Promise.resolve();
    }

    addSound(sound, targetId) {
        const target = this.runtime.getTargetById(targetId);
        if (target) target.sounds.push(sound);
        return Promise.resolve();
    }

    greenFlag() {
        this.greenFlags++;
    }

    stopAll() {
        this.stops++;
    }

    setStageSize(width, height) {
        this.runtime.stageWidth = width;
        this.runtime.stageHeight = height;
    }

    setFramerate(fps) {
        this.runtime.frameLoop.fps = fps;
    }

    setTurboMode(on) {
        this.runtime.turboMode = Boolean(on);
    }

    setInterpolation(on) {
        this.runtime.interpolation = Boolean(on);
    }

    setCompilerOptions(options) {
        this.runtime.compilerOptions = { ...this.runtime.compilerOptions, ...options };
    }

    setRuntimeOptions(options) {
        this.runtime.runtimeOptions = { ...this.runtime.runtimeOptions, ...options };
    }
}
