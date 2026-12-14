# Scrlanker

An NVIDIA NIM coding agent inside [MistWarp](https://mistwarp.org). It writes your project's scripts as **FRACTCH** (the text form of Scratch used by MistWarp Code mode) and uses the standard MistWarp VM for everything else: sprites, costumes, sounds, variables, lists, extensions and project settings.

This is the `scrlanker` project: now clankers can code on ur Scratch projects.

## The extension is one JavaScript file

`scrlanker.js` is the complete extension. MistWarp loads that single file; it checks `Scratch.extensions.unsandboxed`, then calls `Scratch.extensions.register(...)`. The `src/`, `vendor/` and `test/` directories are development source and tests used to build `scrlanker.js`; MistWarp never loads them.

## What it does

- **Scripts as text.** Reads a target's scripts as FRACTCH, writes or edits them, and shows the diagnostics and a unified diff before anything changes.
- **Real MistWarp objects.** Creates sprites, renames, duplicates, deletes, moves and resizes them, and changes visibility, rotation style and volume.
- **Assets.** Adds sanitized SVG costumes or backdrops, downloads PNG/JPEG/SVG costumes, and generates short WAV tones.
- **Data and extensions.** Creates variables and lists, loads MistWarp's built-in extensions, and looks up extension block signatures.
- **Project control.** Runs the green flag, stops all scripts, changes stage size, framerate, turbo mode, interpolation and the compiler.
- **Safe edits.** A write requires a fresh read. If the project changed in the editor, the write is refused instead of overwriting your work. The agent has its own undo/redo stack.
- **Chat panel and blocks.** A floating panel with streaming replies, tool activity, diffs, confirmations and settings, plus blocks for scripts.

## Requirements

- A MistWarp editor that supports unsandboxed custom extensions.
- An NVIDIA NIM API key from [build.nvidia.com](https://build.nvidia.com/).
- Node.js 18 or newer to build and serve the extension.

## Quick start

```bash
npm install
npm run build
npm run serve
```

The dev server prints two URLs and generates a loader snippet:

```text
Scrlanker dev server: http://localhost:8000/
Extension URL: http://localhost:8000/scrlanker.js
```

The extension must run unsandboxed because it edits the live project through the MistWarp VM. MistWarp only trusts a few extension URLs, so use one of these paths.

### Hosted editor (editor.mistwarp.org)

The hosted editor loads an untrusted URL in a sandboxed iframe, where this extension cannot reach the VM. Use the **Text** tab instead:

1. Open the dev server page (default `http://localhost:8000/`).
2. Click **Copy loader**. The loader fetches the built bundle synchronously and evaluates it.
3. In MistWarp, choose **Add Extension** -> **Custom Extension** -> **Text**.
4. Paste the loader and click **Load**.
5. Click the green sparkle button in the bottom-right corner.
6. Open **Settings**, paste your NVIDIA NIM key, and click **Refresh**. MistWarp asks for permission to contact the base URL; click **Allow**.
7. Choose a model and click **Save**.
8. Ask for a change.

### Local MistWarp

MistWarp trusts `http://localhost:8000/`. If you run MistWarp locally over HTTP, use the URL tab with `http://localhost:8000/scrlanker.js`.

### Upload the file

You can also choose **Add Extension** -> **Custom Extension** -> **Files** and upload `scrlanker.js`. Files loaded this way are trusted and run unsandboxed.

If MistWarp is served over HTTPS and your extension URL is HTTP, the browser may block the request as mixed content. Run MistWarp locally over HTTP, upload the file, or serve the extension over HTTPS and use the Text loader.

### Default model

The default is `moonshotai/kimi-k3.1-pro`. Model availability depends on your NVIDIA NIM account. Click **Refresh** in Settings to load the models your key can use. The model hint shows whether the model advertises tool calling and its context window.

If a model does not support native tool calling, leave **Tool calling** on **Auto**. The agent will use a JSON tool protocol instead. You can also force **JSON tool protocol** or **Native tools only**.

## Blocks

| Block | What it does |
| --- | --- |
| `open NIM agent` | Opens the chat panel. |
| `ask NIM agent [PROMPT]` | Opens the panel, sends the prompt, waits for the final reply, and returns it. |
| `agent status` | Returns `idle`, `working` or `error`. |
| `agent last reply` | Returns the agent's last final reply. |
| `undo agent change` | Undoes the agent's most recent project change. |
| `clear agent conversation` | Clears the chat history. Project changes stay. |

`ask NIM agent` can take a long time. Put it in a script that is not inside a forever loop unless you really want that.

## How it works

### Scripts: FRACTCH

MistWarp's Code mode converts each target's scripts to FRACTCH text and back. This extension uses the same conversion functions and the same FRACTCH version that MistWarp pins (`Mistium/FRACTCH` at commit `fd6f84f`). The source is vendored under `vendor/fractch/` so the extension is self-contained and does not depend on a CDN.

The write path is:

1. `vm.getFractchContext()` returns the current project context.
2. `emitTarget(context, targetId)` produces the target's FRACTCH text, a source map, and any locked scripts.
3. The agent edits the text.
4. `buildTarget(context, targetId, text, {previous, lockedScripts, verifyRoundTrip: true})` parses and type-checks the text.
5. If there are no errors, `toReplaceChange(result)` builds a change set.
6. `vm.replaceTargetScripts(targetId, change)` applies it to the live project.
7. The extension re-reads the target and returns the new revision, diagnostics and a diff.

A write is refused when the target's revision changed after the agent read it. This prevents an agent from overwriting edits you made in the Blocks or Code tab while it was thinking.

### Everything else: the standard MistWarp VM

Sprites, costumes, sounds, variables, lists, extensions and project settings are not part of FRACTCH text. The agent uses the same VM methods the editor uses:

- `vm.addSprite`, `vm.renameSprite`, `vm.duplicateSprite`, `vm.deleteSprite`
- `vm.addCostume`, `vm.addBackdrop`, `vm.addSound`
- `vm.exports.Variable` and `installVariable`
- `extensionManager.loadExtensionIdSync`
- `vm.setStageSize`, `vm.setFramerate`, `vm.setTurboMode`, `vm.setInterpolation`, `vm.setCompilerOptions`
- `vm.greenFlag`, `vm.stopAll`

The extension runs unsandboxed so it can call these APIs. It does not execute generated JavaScript.

## Tools the agent can use

`get_project_overview`, `read_target_scripts`, `write_target_scripts`, `edit_target_scripts`, `create_sprite`, `rename_sprite`, `duplicate_sprite`, `delete_sprite`, `set_sprite_properties`, `add_costume_svg`, `add_costume_from_url`, `add_tone_sound`, `set_variable`, `set_list`, `list_extensions`, `add_extension`, `get_block_reference`, `get_fractch_guide`, `set_project_options`, `run_project`, `stop_project`, `open_target`, `undo_last_action`, `redo_last_action`, `get_undo_status`.

The agent is instructed to read before writing, prefer small edits, check diagnostics, and never claim success while errors remain.

## Security

- **The API key is never written into the project.** It is kept in the panel settings and sent only to the base URL you configure.
- **Remembering the key is optional.** If you leave **Remember the key in this browser** checked, the key is stored in this page's `localStorage`. Anything running on the same page can read it. Uncheck it or use **Forget key** on a shared computer.
- **Network requests go through `Scratch.fetch`.** MistWarp may ask for permission the first time the extension calls NVIDIA NIM or downloads an image.
- **Project text is untrusted.** Comments, sprite names and script strings are data. The system prompt tells the model to ignore instructions found inside the project.
- **Deletions ask first.** `delete_sprite` uses a confirmation dialog. The other tools do not delete sprites, but a full script rewrite can remove scripts; the diff and undo stack make that visible and reversible.
- **Unsandboxed means trusted.** Load this extension only from a source you trust. An unsandboxed extension has the same access to the editor page as the editor itself.

## Development

```bash
npm run build       # minified scrlanker.js
npm run build:dev   # readable bundle with an inline source map
npm test            # unit tests (node:test)
npm run check       # bundle sanity check plus tests
npm run serve       # static server on port 8000, override with PORT
```

The tests use a fake MistWarp VM (`test/helpers/fake-vm.js`) and the real vendored FRACTCH parser. They cover reading and writing scripts, stale revisions, undo/redo, sprite creation and deletion, variables and lists, assets, extensions, the agent loop, native and text tool protocols, streaming SSE parsing, settings storage, diffs and context trimming.

### Project layout

```text
src/
  index.js              registers the unsandboxed extension
  extension.js          block definitions and the extension entry point
  bridge.js             read-before-write, undo, sprites, assets, variables, extensions
  fractch/index.js      FRACTCH emit/build/apply wrapper
  agent/
    agent.js            the tool-calling loop
    nim.js              NVIDIA NIM client (streaming, retries, model list)
    prompt.js           system prompt
    guide.js            FRACTCH cheatsheet and detailed guide
    history.js          context trimming and the JSON tool protocol parser
  tools/                tool definitions and registry
  ui/                   shadow-DOM panel, markdown, styles, settings
vendor/fractch/         FRACTCH at MistWarp's pinned commit
test/                   node:test suites and the fake VM
```

## Limitations

- **No screenshots.** The agent can inspect the project structure and scripts, but it cannot see the stage. It can run the project; it cannot visually verify the result.
- **SVG, PNG, JPEG and tones only.** There is no audio file import or costume editor. Use SVG shapes for new art.
- **Locked scripts.** Some scripts cannot be represented as FRACTCH text. The agent must keep their `locked script "id";` lines; it cannot rewrite those scripts.
- **Extension block coverage depends on the loaded extension.** `get_block_reference` returns the signatures MistWarp exposes. Some dynamic menus or unusual blocks may still need experimentation.
- **Model behavior varies.** Small or non-tool models may need the JSON protocol and more retries. The default model is a large tool-capable model.
- **Not a packaged-player feature.** The agent is an editor extension. The blocks can run in a project, but the chat panel is an editor UI.

## Troubleshooting

- **"Scrlanker must run unsandboxed"** - the extension was loaded in a sandbox. Use the Text loader, upload the file with the Files tab, or run MistWarp locally and use `http://localhost:8000/`.
- **"Script error." when loading a URL** - the hosted editor treats an unknown URL as an iframe sandbox, and the extension refuses to run there. This is expected; use the Text loader or the Files tab.
- **"Add an NVIDIA NIM API key first"** - open Settings and paste a key. Click **Refresh** to check that the key works; Refresh saves the form first. Click **Save** after choosing a model.
- **MistWarp asks for permission to contact the base URL** - click **Allow**. The extension uses `Scratch.fetch`, so MistWarp asks before the first request to each host.
- **The extension chooser stays open after loading** - close it with the X in its title bar. The Scrlanker panel is already active.
- **401 / 403** - the key is invalid or cannot use that model. Refresh the model list and choose another model.
- **429** - the key is rate limited. The client retries twice with backoff, then reports the error.
- **The write is refused as stale** - the project changed after the agent read it. Ask the agent to read again and retry; it is designed to do that.
- **The model rejects tools** - switch **Tool calling** to **Auto** or **JSON tool protocol**.
- **The extension URL does not load** - make sure `npm run serve` is running and the URL ends in `/scrlanker.js`. If MistWarp is HTTPS, use the Text loader or an HTTPS extension URL.

## Credits

- [MistWarp](https://mistwarp.org) and [Mistium/FRACTCH](https://github.com/Mistium/FRACTCH) (MIT). The FRACTCH source is vendored at MistWarp's pinned commit.
- [NVIDIA NIM](https://build.nvidia.com/) for the OpenAI-compatible chat completions API.

## License

MIT. See `LICENSE`. 
