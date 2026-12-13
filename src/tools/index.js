import { guideSection } from '../agent/guide.js';
import { truncate } from '../util/text.js';

const targetArg = {
    type: 'string',
    description: 'Sprite name, target id, or "Stage".'
};

const baseRevisionArg = {
    type: 'string',
    description: 'The revision returned by read_target_scripts. Required after a read; the write is refused if the project changed.'
};

const objectSchema = (properties, required = []) => ({
    type: 'object',
    properties,
    required,
    additionalProperties: false
});

export const createTools = () => [
    {
        name: 'get_project_overview',
        description: 'List the stage, sprites, scripts, variables, lists, costumes, sounds, extensions and project settings. Call this first.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.projectOverview()
    },
    {
        name: 'read_target_scripts',
        description: 'Read one target\'s scripts as FRACTCH text. Returns a revision. Read before writing or editing.',
        parameters: objectSchema({
            target: targetArg
        }, ['target']),
        handler: (args, { bridge }) => {
            const read = bridge.readScripts(args.target);
            const limit = 90000;
            const wasTruncated = read.text.length > limit;
            const text = truncate(read.text, limit, 'Use edit_target_scripts for targeted changes to the omitted part.');
            return {
                ...read,
                text,
                textLength: read.text.length,
                truncated: wasTruncated,
                hint: wasTruncated
                    ? 'Part of the text is omitted. Use edit_target_scripts with exact snippets, or edit a target with smaller scripts.'
                    : undefined
            };
        }
    },
    {
        name: 'write_target_scripts',
        description: 'Replace all scripts of a target with FRACTCH text. Requires a prior read and its revision. Nothing is applied if FRACTCH reports errors.',
        parameters: objectSchema({
            target: targetArg,
            text: { type: 'string', maxLength: 500000, description: 'The complete FRACTCH text for this target.' },
            baseRevision: baseRevisionArg
        }, ['target', 'text']),
        handler: (args, { bridge }) => bridge.writeScripts(args.target, args.text, {
            baseRevision: args.baseRevision
        })
    },
    {
        name: 'edit_target_scripts',
        description: 'Replace exact snippets in a target\'s current FRACTCH text. Safer and cheaper than rewriting the whole file. Requires a prior read.',
        parameters: objectSchema({
            target: targetArg,
            edits: {
                type: 'array',
                description: 'Ordered find/replace operations. Each find must match exactly one place unless all is true.',
                items: {
                    type: 'object',
                    properties: {
                        find: { type: 'string' },
                        replace: { type: 'string' },
                        all: { type: 'boolean' }
                    },
                    required: ['find', 'replace']
                }
            },
            baseRevision: baseRevisionArg
        }, ['target', 'edits']),
        handler: (args, { bridge }) => bridge.editScripts(args.target, args.edits, {
            baseRevision: args.baseRevision
        })
    },
    {
        name: 'create_sprite',
        description: 'Create a new sprite with a blank costume and select it. Returns its id, revision and empty scripts.',
        parameters: objectSchema({
            name: { type: 'string', maxLength: 100, description: 'The new sprite name.' }
        }, ['name']),
        handler: (args, { bridge }) => bridge.createSprite(args.name)
    },
    {
        name: 'rename_sprite',
        description: 'Rename a sprite. The Stage cannot be renamed.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 100 }
        }, ['target', 'name']),
        handler: (args, { bridge }) => bridge.renameSprite(args.target, args.name)
    },
    {
        name: 'duplicate_sprite',
        description: 'Duplicate a sprite and return the copy.',
        parameters: objectSchema({
            target: targetArg
        }, ['target']),
        handler: (args, { bridge }) => bridge.duplicateSprite(args.target)
    },
    {
        name: 'delete_sprite',
        description: 'Delete a sprite and all of its scripts, costumes and sounds. The user is asked to confirm.',
        parameters: objectSchema({
            target: targetArg
        }, ['target']),
        destructive: true,
        handler: (args, { bridge }) => bridge.deleteSprite(args.target)
    },
    {
        name: 'set_sprite_properties',
        description: 'Change sprite position, direction, size, visibility, rotation style, draggable or volume. On the Stage, change tempo, volume or video settings.',
        parameters: objectSchema({
            target: targetArg,
            x: { type: 'number' },
            y: { type: 'number' },
            direction: { type: 'number' },
            size: { type: 'number' },
            visible: { type: 'boolean' },
            rotationStyle: { type: 'string', enum: ['all around', 'left-right', "don't rotate"] },
            draggable: { type: 'boolean' },
            volume: { type: 'number' },
            tempo: { type: 'number' },
            videoState: { type: 'string', enum: ['on', 'off', 'on-flipped'] },
            videoTransparency: { type: 'number' },
            textToSpeechLanguage: { type: 'string' }
        }, ['target']),
        handler: (args, { bridge }) => {
            const properties = { ...args };
            delete properties.target;
            return bridge.setSpriteProperties(args.target, properties);
        }
    },
    {
        name: 'add_costume_svg',
        description: 'Add an SVG costume to a sprite or an SVG backdrop to the Stage. The SVG is sanitized. Generate simple shapes with a viewBox.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 100 },
            svg: { type: 'string', maxLength: 2000000 },
            centerX: { type: 'number', description: 'Rotation center X. Defaults to half the width.' },
            centerY: { type: 'number', description: 'Rotation center Y. Defaults to half the height.' }
        }, ['target', 'name', 'svg']),
        handler: (args, { bridge }) => bridge.addCostumeSvg(args.target, args.name, args.svg, {
            centerX: args.centerX,
            centerY: args.centerY
        })
    },
    {
        name: 'add_costume_from_url',
        description: 'Download a PNG, JPEG or SVG and add it as a costume or backdrop. The user may be asked for network permission.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 100 },
            url: { type: 'string', maxLength: 4000 }
        }, ['target', 'name', 'url']),
        handler: (args, { bridge }) => bridge.addCostumeFromUrl(args.target, args.name, args.url)
    },
    {
        name: 'add_tone_sound',
        description: 'Generate a short WAV tone and add it as a sound. Useful for beeps, jumps and simple game effects.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 100 },
            frequency: { type: 'number', description: 'Hertz, 20 to 20000. Default 440.' },
            duration: { type: 'number', description: 'Seconds, 0.05 to 10. Default 0.5.' },
            waveform: { type: 'string', enum: ['sine', 'square', 'triangle', 'saw'] },
            volume: { type: 'number', description: '0 to 1. Default 0.6.' }
        }, ['target', 'name']),
        handler: (args, { bridge }) => bridge.addToneSound(args.target, args.name, {
            frequency: args.frequency,
            duration: args.duration,
            waveform: args.waveform,
            volume: args.volume
        })
    },
    {
        name: 'set_variable',
        description: 'Create or update a variable value. Global variables live on the Stage; local variables belong to a sprite. Declaring variables in FRACTCH is usually better.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 200 },
            value: { description: 'The new value. Numbers, strings and booleans are accepted.' },
            scope: { type: 'string', enum: ['auto', 'global', 'local'] }
        }, ['target', 'name', 'value']),
        handler: (args, { bridge }) => bridge.setVariable(args.target, args.name, args.value, args.scope || 'auto')
    },
    {
        name: 'set_list',
        description: 'Create or replace a list value. Global lists live on the Stage; local lists belong to a sprite.',
        parameters: objectSchema({
            target: targetArg,
            name: { type: 'string', maxLength: 200 },
            items: { type: 'array', items: {} },
            scope: { type: 'string', enum: ['auto', 'global', 'local'] }
        }, ['target', 'name', 'items']),
        handler: (args, { bridge }) => bridge.setList(args.target, args.name, args.items, args.scope || 'auto')
    },
    {
        name: 'list_extensions',
        description: 'List loaded extensions and the built-in extensions that can be added.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.listExtensions()
    },
    {
        name: 'add_extension',
        description: 'Load a built-in MistWarp extension (pen, music, videoSensing, text2speech, translate and others). Use its blocks in FRACTCH so it is saved with the project.',
        parameters: objectSchema({
            id: { type: 'string', maxLength: 100 }
        }, ['id']),
        handler: (args, { bridge }) => bridge.addExtension(args.id)
    },
    {
        name: 'get_block_reference',
        description: 'Search FRACTCH block aliases and loaded extension block signatures. Use this instead of guessing block names or argument names.',
        parameters: objectSchema({
            query: { type: 'string', maxLength: 200 },
            extension: { type: 'string', maxLength: 100 }
        }),
        handler: (args, { bridge, vm }) => bridge.blockReference(vm.getFractchContext(), args.query, args.extension)
    },
    {
        name: 'get_fractch_guide',
        description: 'Read detailed FRACTCH syntax and gotchas. Sections: basics, variables, lists, control, motion_looks, sensing_operators, custom_blocks, extensions, assets, gotchas.',
        parameters: objectSchema({
            section: { type: 'string', maxLength: 100 }
        }),
        handler: args => guideSection(args.section)
    },
    {
        name: 'set_project_options',
        description: 'Change stage size, framerate, turbo mode, interpolation or the compiler.',
        parameters: objectSchema({
            stageSize: {
                type: 'object',
                properties: {
                    width: { type: 'number' },
                    height: { type: 'number' }
                }
            },
            framerate: { type: 'number' },
            turbo: { type: 'boolean' },
            interpolation: { type: 'boolean' },
            compiler: { type: 'boolean' }
        }),
        handler: (args, { bridge }) => bridge.setProjectOptions(args)
    },
    {
        name: 'run_project',
        description: 'Click the green flag and start the project.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.runProject()
    },
    {
        name: 'stop_project',
        description: 'Click the stop sign and stop every script.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.stopProject()
    },
    {
        name: 'open_target',
        description: 'Select a sprite or the Stage in the editor so the user can see it.',
        parameters: objectSchema({
            target: targetArg
        }, ['target']),
        handler: (args, { bridge }) => bridge.openTarget(args.target)
    },
    {
        name: 'undo_last_action',
        description: 'Undo the agent\'s most recent script, sprite or rename change.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.undoLastAction()
    },
    {
        name: 'redo_last_action',
        description: 'Redo the most recently undone agent change.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.redoLastAction()
    },
    {
        name: 'get_undo_status',
        description: 'Show how many agent changes can be undone or redone.',
        parameters: objectSchema({}),
        handler: (args, { bridge }) => bridge.undoStatus()
    }
];
