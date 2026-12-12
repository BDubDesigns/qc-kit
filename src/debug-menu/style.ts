/**
 * The debug menu's look: plain and readable, no game's styling. Sized in `--qc-debug-u` (1px by
 * default; a game that scales its page sets it to its own unit) so its buttons stay finger-sized.
 * Sections flow into columns when there's room (a phone on its side, a laptop).
 */
export const debugMenuCss = `
.qc-debug-panel {
  --qc-debug-u: 1px;
  position: fixed; inset: 0; z-index: 2147483000; overflow-y: auto; overscroll-behavior: contain;
  box-sizing: border-box; padding: calc(12 * var(--qc-debug-u));
  padding: max(calc(12 * var(--qc-debug-u)), env(safe-area-inset-top))
    max(calc(12 * var(--qc-debug-u)), env(safe-area-inset-right))
    max(calc(12 * var(--qc-debug-u)), env(safe-area-inset-bottom))
    max(calc(12 * var(--qc-debug-u)), env(safe-area-inset-left));
  background: rgba(16, 18, 24, 0.96); color: #f2f2f2;
  font: calc(15 * var(--qc-debug-u)) / 1.35 system-ui, sans-serif; text-align: left;
  -webkit-user-select: text; user-select: text; touch-action: pan-y;
}
.qc-debug-panel[hidden] { display: none; }
.qc-debug-panel * { box-sizing: border-box; }
.qc-debug-header { display: flex; align-items: center; gap: calc(12 * var(--qc-debug-u));
  margin-bottom: calc(8 * var(--qc-debug-u)); }
.qc-debug-header > div { flex: 1; min-width: 0; }
.qc-debug-panel h1 { font-size: calc(20 * var(--qc-debug-u)); margin: 0; }
.qc-debug-panel h2 { font-size: calc(16 * var(--qc-debug-u)); margin: 0 0 calc(6 * var(--qc-debug-u)); }
.qc-debug-panel p { margin: 0 0 calc(6 * var(--qc-debug-u)); overflow-wrap: anywhere; }
.qc-debug-build { opacity: 0.7; font-size: calc(13 * var(--qc-debug-u)); }
.qc-debug-body { display: grid; gap: calc(10 * var(--qc-debug-u));
  grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(260 * var(--qc-debug-u))), 1fr)); }
.qc-debug-section { background: rgba(255, 255, 255, 0.07); border-radius: calc(10 * var(--qc-debug-u));
  padding: calc(10 * var(--qc-debug-u)); }
.qc-debug-row { display: flex; flex-wrap: wrap; gap: calc(8 * var(--qc-debug-u)); }
.qc-debug-panel button {
  min-height: calc(44 * var(--qc-debug-u)); min-width: calc(44 * var(--qc-debug-u));
  padding: 0 calc(14 * var(--qc-debug-u)); border: 0; border-radius: calc(8 * var(--qc-debug-u));
  background: #3b6fd8; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
  touch-action: manipulation;
}
.qc-debug-panel button:disabled { opacity: 0.45; cursor: default; }
.qc-debug-panel button.qc-debug-close { background: #555b66; }
.qc-debug-status { min-height: 1.35em; font-weight: 600; }
.qc-debug-code { font: 700 calc(32 * var(--qc-debug-u)) / 1.2 ui-monospace, monospace;
  letter-spacing: 0.12em; margin: calc(4 * var(--qc-debug-u)) 0; }
.qc-debug-code:empty { display: none; }
.qc-debug-note { opacity: 0.75; font-size: calc(13 * var(--qc-debug-u)); }
`;
