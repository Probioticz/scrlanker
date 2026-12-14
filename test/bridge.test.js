import test from 'node:test';
import assert from 'node:assert/strict';
import { ProjectBridge } from '../src/bridge.js';
import { FakeVM } from './helpers/fake-vm.js';

const setup = (options = {}) => {
    const vm = new FakeVM();
    const bridge = new ProjectBridge(vm, {
        confirmHandler: options.confirm || (async () => true)
    });
    return { vm, bridge };
};

test('reads and writes FRACTCH scripts through the VM', () => {
    const { vm, bridge } = setup();
    const read = bridge.readScripts('Sprite1');
    assert.equal(read.text.trim(), '');
    assert.ok(read.revision);

    const text = 'when flag {\n  move 10;\n}\n';
    const result = bridge.writeScripts('Sprite1', text, { baseRevision: read.revision });
    assert.equal(result.ok, true);
    assert.equal(result.summary.scriptsCreated, 1);
    assert.match(result.diff, /\+when flag/);
    assert.equal(vm.workspaceUpdates, 1);

    const again = bridge.readScripts('Sprite1');
    assert.match(again.text, /move 10/);
    assert.equal(again.revision, result.revision);
});

test('edits exact snippets and reports missing or ambiguous text', () => {
    const { bridge } = setup();
    const read = bridge.readScripts('Sprite1');
    const text = 'when flag {\n  move 10;\n  move 10;\n}\n';
    const written = bridge.writeScripts('Sprite1', text, { baseRevision: read.revision });
    assert.equal(written.ok, true);

    const ambiguous = () => bridge.editScripts('Sprite1', [{ find: 'move 10', replace: 'move 20' }]);
    assert.throws(ambiguous, /appears 2 times/);

    const edited = bridge.editScripts('Sprite1', [{
        find: 'move 10;\n  move 10;',
        replace: 'move 20;\n  move 20;'
    }], { baseRevision: written.revision });
    assert.equal(edited.ok, true);
    assert.match(bridge.readScripts('Sprite1').text, /move 20/);

    const missing = () => bridge.editScripts('Sprite1', [{ find: 'turn 90', replace: 'turn 45' }]);
    assert.throws(missing, /Could not find this text/);
});

test('refuses a write when the project changed after the read', () => {
    const { vm, bridge } = setup();
    const read = bridge.readScripts('Sprite1');
    vm.runtime.getTargetById('sprite1').blocksRevision++;
    assert.throws(
        () => bridge.writeScripts('Sprite1', 'when flag {\n  move 1;\n}\n', { baseRevision: read.revision }),
        /changed since/
    );
});

test('undoes and redoes a script change', () => {
    const { bridge } = setup();
    const read = bridge.readScripts('Sprite1');
    const written = bridge.writeScripts('Sprite1', 'when flag {\n  move 10;\n}\n', { baseRevision: read.revision });
    assert.equal(written.ok, true);
    assert.match(bridge.readScripts('Sprite1').text, /move 10/);

    const undone = bridge.undoLastAction();
    assert.equal(undone.ok, true);
    assert.doesNotMatch(bridge.readScripts('Sprite1').text, /move 10/);

    const redone = bridge.redoLastAction();
    assert.equal(redone.ok, true);
    assert.match(bridge.readScripts('Sprite1').text, /move 10/);
});

test('creates a sprite and writes its first script', async () => {
    const { vm, bridge } = setup();
    const created = await bridge.createSprite('Player');
    assert.equal(created.ok, true);
    assert.equal(created.target.name, 'Player');
    assert.equal(vm.editingTarget.name, 'Player');

    const written = bridge.writeScripts(created.target.id, 'when flag {\n  say "hi";\n}\n', {
        baseRevision: created.revision
    });
    assert.equal(written.ok, true);
    assert.match(bridge.readScripts('Player').text, /say "hi"/);
});

test('asks before deleting a sprite and can undo the deletion', async () => {
    const refused = setup({ confirm: async () => false });
    const denied = await refused.bridge.deleteSprite('Sprite1');
    assert.equal(denied.ok, false);
    assert.ok(refused.vm.runtime.getTargetById('sprite1'));

    const allowed = setup({ confirm: async () => true });
    const deleted = await allowed.bridge.deleteSprite('Sprite1');
    assert.equal(deleted.ok, true);
    assert.equal(allowed.vm.runtime.getTargetById('sprite1'), null);

    const undone = allowed.bridge.undoLastAction();
    assert.equal(undone.ok, true);
    assert.ok(allowed.vm.runtime.getTargetById('sprite1'));
});

test('sets variables and lists with the standard VM objects', () => {
    const { vm, bridge } = setup();
    const variable = bridge.setVariable('Sprite1', 'score', 5, 'global');
    assert.equal(variable.ok, true);
    assert.equal(variable.created, true);
    const stage = vm.runtime.getTargetForStage();
    assert.equal(stage.lookupVariableByNameAndType('score', '').value, 5);

    const list = bridge.setList('Sprite1', 'items', ['a', 'b'], 'global');
    assert.equal(list.ok, true);
    assert.deepEqual(stage.lookupVariableByNameAndType('items', 'list').value, ['a', 'b']);
});

test('adds an SVG costume and a generated WAV sound', async () => {
    const { vm, bridge } = setup();
    const costume = await bridge.addCostumeSvg(
        'Sprite1',
        'box',
        '<svg width="10" height="20"><rect width="10" height="20"/></svg>'
    );
    assert.equal(costume.ok, true);
    assert.equal(costume.costume.width, 10);
    assert.equal(costume.costume.height, 20);
    assert.equal(vm.runtime.getTargetById('sprite1').costumes.length, 2);

    const sound = await bridge.addToneSound('Sprite1', 'beep', { frequency: 440, duration: 0.1 });
    assert.equal(sound.ok, true);
    const sounds = vm.runtime.getTargetById('sprite1').sounds;
    assert.equal(sounds.length, 1);
    assert.equal(sounds[0].dataFormat, 'wav');
    assert.ok(sounds[0].sampleCount > 0);
});

test('loads built-in extensions and exposes their block signatures', () => {
    const { vm, bridge } = setup();
    const loaded = bridge.addExtension('pen');
    assert.equal(loaded.ok, true);
    assert.ok(loaded.loaded.includes('pen'));
    assert.throws(() => bridge.addExtension('not-real'), /not a built-in/);

    const context = vm.getFractchContext();
    const reference = bridge.blockReference(context, 'demo');
    assert.ok(reference.results.some(entry => entry.name === 'pen.demo'));
});

test('reports the project overview and searches the language reference', () => {
    const { vm, bridge } = setup();
    const overview = bridge.projectOverview();
    assert.equal(overview.stage.name, 'Stage');
    assert.equal(overview.sprites.length, 1);
    assert.equal(overview.sprites[0].name, 'Sprite1');

    const reference = bridge.blockReference(vm.getFractchContext(), 'move');
    assert.ok(reference.results.some(entry => entry.name === 'move'));
});

test('runs and stops the project and changes project options', () => {
    const { vm, bridge } = setup();
    bridge.runProject();
    bridge.stopProject();
    assert.equal(vm.greenFlags, 1);
    assert.equal(vm.stops, 1);
    const options = bridge.setProjectOptions({ stageSize: { width: 640, height: 360 }, framerate: 60, turbo: true });
    assert.equal(options.ok, true);
    assert.equal(vm.runtime.stageWidth, 640);
    assert.equal(vm.runtime.frameLoop.fps, 60);
    assert.equal(vm.runtime.turboMode, true);
});
