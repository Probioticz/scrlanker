import {
    buildTarget,
    checkFractch,
    emitTarget,
    languageReference,
    md5hex,
    toReplaceChange
} from '../../vendor/fractch/src/browser.js';
import { KNOWN_OPCODES } from '../../vendor/fractch/src/knownOpcodes.js';
import { hashText } from '../util/text.js';

export { buildTarget, checkFractch, emitTarget, languageReference, md5hex, toReplaceChange, KNOWN_OPCODES };

export const revisionFor = (context, entry, text) => hashText([
    text,
    entry.changeKey,
    entry.blocksRevision,
    entry.declRevision,
    context.generation,
    context.extensionSignatureHash
].join('|'));

export const findTargetEntry = (context, targetId) => {
    const entry = (context.targets || []).find(target => target.id === targetId);
    if (!entry) throw new Error(`The project no longer has a target with id ${targetId}.`);
    return entry;
};

export const readTarget = (vm, targetId) => {
    const context = vm.getFractchContext();
    const entry = findTargetEntry(context, targetId);
    const emitted = emitTarget(context, targetId);
    return {
        context,
        entry,
        text: emitted.text,
        sourceMap: emitted.sourceMap,
        lockedScripts: emitted.lockedScripts || [],
        revision: revisionFor(context, entry, emitted.text)
    };
};

export const buildAndApply = (vm, targetId, text, previous, lockedScripts) => {
    const context = vm.getFractchContext();
    findTargetEntry(context, targetId);
    const result = buildTarget(context, targetId, text, {
        previous: previous ? { text: previous.text, sourceMap: previous.sourceMap } : undefined,
        lockedScripts,
        verifyRoundTrip: true
    });
    const diagnostics = summarizeDiagnostics(result.diagnostics);
    if (diagnostics.some(item => item.severity === 'error')) {
        return { ok: false, diagnostics, result, context };
    }
    const change = toReplaceChange(result);
    const applied = vm.replaceTargetScripts(targetId, change);
    return { ok: true, diagnostics, result, change, applied, context };
};

export const summarizeDiagnostics = (list, limit = 30) => (Array.isArray(list) ? list : [])
    .slice(0, limit)
    .map(item => ({
        severity: item.severity || 'error',
        code: item.code || null,
        message: item.message || String(item),
        line: typeof item.line === 'number' ? item.line : null,
        column: typeof item.column === 'number' ? item.column : null,
        hint: item.hint || null
    }));

export const formatDiagnostics = diagnostics => (diagnostics || []).map(item => {
    const where = item.line ? `line ${item.line}${item.column ? `:${item.column}` : ''}: ` : '';
    return `${where}${item.message}${item.hint ? ` (${item.hint})` : ''}`;
}).join('\n');

export const extensionSignatures = context => context && context.extensionSignatures
    ? context.extensionSignatures
    : {};

export const opcodeCallName = (extensionId, opcode) => {
    const prefix = `${extensionId}_`;
    const local = typeof opcode === 'string' && opcode.startsWith(prefix) ? opcode.slice(prefix.length) : opcode;
    return `${extensionId}.${local}`;
};
