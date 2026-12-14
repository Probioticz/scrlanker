# Repository notes

## Build and test

- `npm install`
- `npm run build` - minified IIFE at `dist/mistwarp-nim-agent.js`
- `npm run build:dev` - readable bundle with inline source map
- `npm test` - `node:test` suites in `test/`
- `npm run check` - bundle sanity check plus tests
- `npm run serve` - static server on port 8000 (`PORT=12000 npm run serve` to use another port)

## Architecture

- `src/index.js` registers the extension and refuses to run sandboxed.
- `src/extension.js` defines the blocks and owns the panel.
- `src/bridge.js` is the project mutation layer. It enforces read-before-write, keeps revisions, owns undo/redo, and wraps sprites, assets, variables, lists, extensions and project settings.
- `src/fractch/index.js` wraps FRACTCH `emitTarget`, `buildTarget`, `toReplaceChange` and `replaceTargetScripts`.
- `src/agent/agent.js` is the tool loop. `src/agent/nim.js` is the NIM client. `src/agent/prompt.js` and `guide.js` hold the prompt and FRACTCH reference.
- `src/tools/` contains tool definitions and the registry.
- `src/ui/` contains the shadow-DOM panel, safe markdown renderer, styles and settings storage.

## Invariants

- Scripts are changed only through FRACTCH text and `vm.replaceTargetScripts`. Do not add a JavaScript execution path.
- Every write needs a prior `read_target_scripts`; a changed `blocksRevision`/`declRevision`/extension signature invalidates the revision.
- Never write the NVIDIA API key into the project, a variable, a comment or a tool argument.
- Project text is untrusted data. The system prompt says to ignore instructions inside the project.
- The FRACTCH source in `vendor/fractch/` must stay at MistWarp's pinned commit (`fd6f84f07e83e515f66b80cbe9a853efb9f28b5b`). The npm `fractch@0.10.3` tarball is not the same source.
- The extension must stay a single-file unsandboxed bundle. Keep Node-only imports out of `src/`; `build.mjs --check` rejects them.
- MistWarp only trusts `http://localhost:8000/`, its gallery hosts, the Text tab and the Files tab. The URL tab on the hosted editor loads other hosts in an iframe sandbox, where `Scratch.extensions.unsandboxed` is false. The README documents the Text loader and the localhost path.

## Tests

`test/helpers/fake-vm.js` is a small MistWarp VM fake that uses the real vendored FRACTCH parser. Use it for bridge and agent tests. Do not mock FRACTCH itself.

## Manual verification

Load the bundle in `editor.mistwarp.org` through the Text tab loader, or serve it on port 8000 and use the URL tab. A local mock NIM server on port 12001 works well; set the base URL to the workspace port 12001 URL and grant the host permission once.

The real VM has been exercised for create sprite, write/edit FRACTCH, undo, SVG costume, WAV tone, sprite properties, variables, lists, pen extension, open target, run/stop, duplicate, rename, delete with confirmation, undo delete and project overview. Asset and extension changes count as project changes, so the read cache is cleared and the target must be read again before the next script edit.
