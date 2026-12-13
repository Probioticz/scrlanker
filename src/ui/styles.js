export const STYLES = `
:host {
  --mw-accent: #76b900;
  --mw-accent-strong: #5f9700;
  --mw-accent-soft: #eef7dc;
  --mw-surface: #ffffff;
  --mw-surface-2: #f5f6f7;
  --mw-surface-3: #eceff2;
  --mw-border: #d8dde4;
  --mw-text: #1b1f24;
  --mw-muted: #5c6673;
  --mw-danger: #b3261e;
  --mw-danger-soft: #fdeceb;
  --mw-code: #f0f2f5;
  --mw-add: #dff3d2;
  --mw-del: #fbdada;
  --mw-shadow: 0 18px 50px rgba(15, 20, 28, 0.24);
  color-scheme: light;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  color: var(--mw-text);
}
@media (prefers-color-scheme: dark) {
  :host {
    --mw-accent: #9ee22b;
    --mw-accent-strong: #b8f24a;
    --mw-accent-soft: #2c3a1a;
    --mw-surface: #1c1f24;
    --mw-surface-2: #24282e;
    --mw-surface-3: #2d323a;
    --mw-border: #373e47;
    --mw-text: #eef1f4;
    --mw-muted: #9ba6b3;
    --mw-danger: #ff8a84;
    --mw-danger-soft: #3a2020;
    --mw-code: #14171a;
    --mw-add: #1e3a22;
    --mw-del: #3d2022;
    --mw-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
    color-scheme: dark;
  }
}
:host([data-theme="light"]) {
  --mw-accent: #76b900;
  --mw-accent-strong: #5f9700;
  --mw-accent-soft: #eef7dc;
  --mw-surface: #ffffff;
  --mw-surface-2: #f5f6f7;
  --mw-surface-3: #eceff2;
  --mw-border: #d8dde4;
  --mw-text: #1b1f24;
  --mw-muted: #5c6673;
  --mw-danger: #b3261e;
  --mw-danger-soft: #fdeceb;
  --mw-code: #f0f2f5;
  --mw-add: #dff3d2;
  --mw-del: #fbdada;
  --mw-shadow: 0 18px 50px rgba(15, 20, 28, 0.24);
  color-scheme: light;
}
:host([data-theme="dark"]) {
  --mw-accent: #9ee22b;
  --mw-accent-strong: #b8f24a;
  --mw-accent-soft: #2c3a1a;
  --mw-surface: #1c1f24;
  --mw-surface-2: #24282e;
  --mw-surface-3: #2d323a;
  --mw-border: #373e47;
  --mw-text: #eef1f4;
  --mw-muted: #9ba6b3;
  --mw-danger: #ff8a84;
  --mw-danger-soft: #3a2020;
  --mw-code: #14171a;
  --mw-add: #1e3a22;
  --mw-del: #3d2022;
  --mw-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
  color-scheme: dark;
}
*, *::before, *::after { box-sizing: border-box; }
.mw-root {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
}
.mw-fab {
  position: fixed;
  right: 18px;
  bottom: 18px;
  width: 54px;
  height: 54px;
  border: 0;
  border-radius: 50%;
  background: var(--mw-accent);
  color: #10160a;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
  cursor: pointer;
  pointer-events: auto;
  display: grid;
  place-items: center;
  transition: transform 120ms ease, background 120ms ease;
}
.mw-fab:hover { background: var(--mw-accent-strong); transform: translateY(-1px); }
.mw-fab:focus-visible { outline: 3px solid var(--mw-accent-strong); outline-offset: 3px; }
.mw-fab svg { width: 28px; height: 28px; }
.mw-panel {
  position: fixed;
  top: 64px;
  right: 16px;
  bottom: 16px;
  width: min(470px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  background: var(--mw-surface);
  border: 1px solid var(--mw-border);
  border-radius: 16px;
  box-shadow: var(--mw-shadow);
  overflow: hidden;
  pointer-events: auto;
}
.mw-panel[hidden] { display: none; }
.mw-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px 9px 14px;
  background: var(--mw-surface);
  border-bottom: 1px solid var(--mw-border);
}
.mw-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.mw-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--mw-accent);
  box-shadow: 0 0 0 4px var(--mw-accent-soft);
  flex: none;
}
.mw-brand strong { font-size: 14px; letter-spacing: 0.01em; white-space: nowrap; }
.mw-head-actions { display: flex; align-items: center; gap: 4px; }
.mw-icon {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--mw-muted);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
}
.mw-icon:hover { background: var(--mw-surface-2); color: var(--mw-text); }
.mw-icon:disabled { opacity: 0.38; cursor: default; }
.mw-icon:focus-visible, .mw-button:focus-visible, .mw-chip:focus-visible, textarea:focus-visible, input:focus-visible, select:focus-visible {
  outline: 2px solid var(--mw-accent-strong);
  outline-offset: 1px;
}
.mw-subhead {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-bottom: 1px solid var(--mw-border);
  background: var(--mw-surface-2);
  color: var(--mw-muted);
  font-size: 11.5px;
  white-space: nowrap;
  overflow: hidden;
}
.mw-pill {
  display: inline-flex;
  align-items: center;
  max-width: 62%;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--mw-surface);
  border: 1px solid var(--mw-border);
  overflow: hidden;
  text-overflow: ellipsis;
}
.mw-pill.mw-working { color: var(--mw-accent-strong); }
.mw-pill.mw-error { color: var(--mw-danger); }
.mw-settings {
  padding: 12px 14px 14px;
  border-bottom: 1px solid var(--mw-border);
  background: var(--mw-surface-2);
  max-height: 52%;
  overflow-y: auto;
}
.mw-settings[hidden] { display: none; }
.mw-settings h3 {
  margin: 0 0 9px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--mw-muted);
  font-weight: 650;
}
.mw-settings-grid { display: grid; gap: 8px; }
.mw-field { display: grid; gap: 4px; }
.mw-field > span { color: var(--mw-muted); font-size: 11.5px; }
.mw-row { display: flex; gap: 6px; align-items: center; }
.mw-row > input { flex: 1; min-width: 0; }
input, select, textarea {
  font: inherit;
  color: var(--mw-text);
  background: var(--mw-surface);
  border: 1px solid var(--mw-border);
  border-radius: 8px;
  padding: 6px 8px;
}
input[type="checkbox"] { width: 15px; height: 15px; accent-color: var(--mw-accent); }
.mw-check { display: flex; align-items: center; gap: 7px; color: var(--mw-text); font-size: 12px; }
.mw-hint { color: var(--mw-muted); font-size: 11px; line-height: 1.35; }
.mw-button {
  border: 1px solid var(--mw-border);
  background: var(--mw-surface);
  color: var(--mw-text);
  border-radius: 8px;
  padding: 6px 10px;
  font: inherit;
  cursor: pointer;
}
.mw-button:hover { background: var(--mw-surface-3); }
.mw-button.mw-primary { background: var(--mw-accent); border-color: var(--mw-accent); color: #10160a; font-weight: 650; }
.mw-button.mw-primary:hover { background: var(--mw-accent-strong); }
.mw-button.mw-danger { background: var(--mw-danger); border-color: var(--mw-danger); color: #fff; font-weight: 650; }
.mw-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px 6px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  scroll-behavior: smooth;
}
.mw-empty {
  margin: auto 0;
  padding: 18px 8px;
  text-align: center;
  color: var(--mw-muted);
}
.mw-empty strong { display: block; color: var(--mw-text); font-size: 14px; margin-bottom: 4px; }
.mw-msg { display: flex; flex-direction: column; gap: 3px; max-width: 100%; }
.mw-msg-role { color: var(--mw-muted); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; }
.mw-msg-body {
  padding: 8px 10px;
  border-radius: 11px;
  background: var(--mw-surface-2);
  border: 1px solid var(--mw-border);
  overflow-wrap: anywhere;
}
.mw-msg.mw-user { align-items: flex-end; }
.mw-msg.mw-user .mw-msg-body { background: var(--mw-accent-soft); border-color: transparent; white-space: pre-wrap; }
.mw-msg.mw-assistant .mw-msg-body { background: var(--mw-surface); }
.mw-msg.mw-notice .mw-msg-body { background: transparent; border: 0; color: var(--mw-muted); padding: 2px 4px; font-size: 11.5px; }
.mw-msg.mw-error .mw-msg-body { background: var(--mw-danger-soft); border-color: transparent; color: var(--mw-danger); }
.mw-msg-body p { margin: 0 0 6px; }
.mw-msg-body p:last-child { margin-bottom: 0; }
.mw-msg-body h1, .mw-msg-body h2, .mw-msg-body h3, .mw-msg-body h4, .mw-msg-body h5, .mw-msg-body h6 {
  margin: 8px 0 4px;
  font-size: 13.5px;
  line-height: 1.3;
}
.mw-msg-body h1:first-child, .mw-msg-body h2:first-child, .mw-msg-body h3:first-child { margin-top: 0; }
.mw-msg-body ul, .mw-msg-body ol { margin: 4px 0 6px; padding-left: 20px; }
.mw-msg-body li { margin: 2px 0; }
.mw-msg-body blockquote {
  margin: 6px 0;
  padding: 4px 9px;
  border-radius: 7px;
  background: var(--mw-surface-2);
  color: var(--mw-muted);
}
.mw-msg-body hr { border: 0; border-top: 1px solid var(--mw-border); margin: 8px 0; }
.mw-msg-body a { color: var(--mw-accent-strong); }
.mw-msg-body code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  background: var(--mw-code);
  border-radius: 5px;
  padding: 1px 4px;
}
.mw-msg-body pre.code {
  margin: 6px 0;
  padding: 8px 9px;
  border-radius: 8px;
  background: var(--mw-code);
  overflow-x: auto;
}
.mw-msg-body pre.code code { background: transparent; padding: 0; font-size: 11px; line-height: 1.45; }
.mw-tool {
  border: 1px solid var(--mw-border);
  border-radius: 10px;
  background: var(--mw-surface-2);
  padding: 7px 9px;
  font-size: 12px;
}
.mw-tool-head { display: flex; align-items: center; gap: 7px; }
.mw-tool-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mw-tool-status { margin-left: auto; color: var(--mw-muted); font-size: 11px; white-space: nowrap; }
.mw-tool-status.mw-ok { color: var(--mw-accent-strong); }
.mw-tool-status.mw-fail { color: var(--mw-danger); }
.mw-tool-summary { color: var(--mw-muted); font-size: 11.5px; margin-top: 2px; overflow-wrap: anywhere; }
.mw-tool details { margin-top: 5px; }
.mw-tool summary { cursor: pointer; color: var(--mw-muted); font-size: 11px; }
.mw-tool pre {
  margin: 5px 0 0;
  padding: 7px 8px;
  border-radius: 7px;
  background: var(--mw-code);
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.8px;
  line-height: 1.4;
  max-height: 260px;
}
.mw-tool pre.mw-diff { padding: 0; background: var(--mw-surface); border: 1px solid var(--mw-border); }
.mw-diff span { display: block; padding: 0 7px; white-space: pre; }
.mw-diff .d-add { background: var(--mw-add); }
.mw-diff .d-del { background: var(--mw-del); }
.mw-diff .d-hunk { color: var(--mw-muted); background: var(--mw-surface-2); }
.mw-diff .d-note { color: var(--mw-muted); }
.mw-spinner {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid var(--mw-border);
  border-top-color: var(--mw-accent-strong);
  animation: mw-spin 700ms linear infinite;
  flex: none;
}
@keyframes mw-spin { to { transform: rotate(360deg); } }
.mw-suggestions { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 14px 7px; }
.mw-suggestions[hidden] { display: none; }
.mw-chip {
  border: 1px solid var(--mw-border);
  background: var(--mw-surface);
  color: var(--mw-text);
  border-radius: 999px;
  padding: 4px 9px;
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.mw-chip:hover { background: var(--mw-surface-2); }
.mw-composer {
  display: flex;
  gap: 8px;
  align-items: flex-end;
  padding: 9px 14px 8px;
  border-top: 1px solid var(--mw-border);
  background: var(--mw-surface);
}
.mw-composer textarea {
  flex: 1;
  resize: none;
  min-height: 38px;
  max-height: 150px;
  line-height: 1.4;
  padding: 8px 10px;
}
.mw-actions { display: flex; flex-direction: column; gap: 5px; }
.mw-send, .mw-stop {
  border: 1px solid var(--mw-accent);
  background: var(--mw-accent);
  color: #10160a;
  border-radius: 9px;
  padding: 8px 12px;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.mw-send:hover { background: var(--mw-accent-strong); }
.mw-stop { background: var(--mw-danger); border-color: var(--mw-danger); color: #fff; }
.mw-send[hidden], .mw-stop[hidden] { display: none; }
.mw-status {
  padding: 0 14px 9px;
  color: var(--mw-muted);
  font-size: 10.8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mw-modal {
  position: absolute;
  inset: 0;
  background: rgba(10, 14, 18, 0.45);
  display: grid;
  place-items: center;
  padding: 18px;
  z-index: 5;
}
.mw-modal[hidden] { display: none; }
.mw-modal-card {
  width: min(360px, 100%);
  background: var(--mw-surface);
  border: 1px solid var(--mw-border);
  border-radius: 13px;
  box-shadow: var(--mw-shadow);
  padding: 15px;
}
.mw-modal-card h4 { margin: 0 0 6px; font-size: 14px; }
.mw-modal-card p { margin: 0 0 12px; color: var(--mw-muted); }
.mw-modal-actions { display: flex; justify-content: flex-end; gap: 7px; }
.mw-toast {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 54px;
  padding: 8px 11px;
  border-radius: 9px;
  background: var(--mw-text);
  color: var(--mw-surface);
  font-size: 12px;
  box-shadow: var(--mw-shadow);
  z-index: 6;
}
.mw-toast[hidden] { display: none; }
.mw-toast.mw-toast-error { background: var(--mw-danger); color: #fff; }
.mw-panel ::-webkit-scrollbar { width: 10px; height: 10px; }
.mw-panel ::-webkit-scrollbar-thumb { background: var(--mw-border); border-radius: 999px; border: 3px solid var(--mw-surface); }
.mw-panel ::-webkit-scrollbar-track { background: transparent; }
@media (max-width: 720px) {
  .mw-panel {
    top: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    border-radius: 0;
    border: 0;
  }
  .mw-fab { right: 12px; bottom: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .mw-messages { scroll-behavior: auto; }
  .mw-spinner { animation-duration: 1.4s; }
  .mw-fab { transition: none; }
}
`;
