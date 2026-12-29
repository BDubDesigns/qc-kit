/**
 * tuning's look: plain and readable, no game's styling, like the debug menu's. Sized in `--qc-tune-u`
 * (1px by default; a game that scales its page sets it to its own unit). The panel leaves part of the
 * game in sight, so what a slider does shows at once: it takes the bottom of an upright screen and one
 * side of a wide one.
 */
export const tuningCss = `
.qc-tune-sign, .qc-tune-news, .qc-tune-panel {
  --qc-tune-u: 1px; box-sizing: border-box; color: #f2f2f2; text-align: left;
  font: calc(15 * var(--qc-tune-u)) / 1.3 system-ui, sans-serif;
}
.qc-tune-panel *, .qc-tune-news * { box-sizing: border-box; }
.qc-tune-sign {
  position: fixed; z-index: 2147482000; left: 50%; transform: translateX(-50%);
  top: max(calc(8 * var(--qc-tune-u)), env(safe-area-inset-top));
  display: flex; align-items: center; gap: calc(8 * var(--qc-tune-u));
  min-height: calc(40 * var(--qc-tune-u)); padding: 0 calc(14 * var(--qc-tune-u)); border: 0;
  border-radius: calc(20 * var(--qc-tune-u)); background: rgba(16, 18, 24, 0.85);
  font-weight: 600; white-space: nowrap; cursor: pointer; touch-action: manipulation;
}
.qc-tune-sign[hidden], .qc-tune-panel[hidden], .qc-tune-panel [hidden] { display: none; }
.qc-tune-lamp { flex: none; width: calc(10 * var(--qc-tune-u)); height: calc(10 * var(--qc-tune-u));
  border-radius: 50%; background: #8a93a3; }
.qc-tune-lamp[data-is='listening'] { background: #35c273; }
.qc-tune-lamp[data-is='offline'] { background: #ffb743; }
.qc-tune-news {
  position: fixed; z-index: 2147482000; left: 50%; transform: translateX(-50%);
  top: calc(max(calc(8 * var(--qc-tune-u)), env(safe-area-inset-top)) + 48 * var(--qc-tune-u));
  display: grid; justify-items: center; gap: calc(4 * var(--qc-tune-u));
  width: max-content; max-width: calc(100% - 24 * var(--qc-tune-u)); margin: 0;
  opacity: 0; pointer-events: none; transition: opacity 0.3s;
}
.qc-tune-news.on { opacity: 1; pointer-events: auto; }
.qc-tune-news span { padding: calc(4 * var(--qc-tune-u)) calc(12 * var(--qc-tune-u));
  border-radius: calc(14 * var(--qc-tune-u)); background: rgba(16, 18, 24, 0.85); font-weight: 600; }
.qc-tune-panel {
  position: fixed; z-index: 2147482000; inset: auto 0 0 0; height: 58%;
  display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; gap: calc(8 * var(--qc-tune-u));
  padding: calc(12 * var(--qc-tune-u)) max(calc(12 * var(--qc-tune-u)), env(safe-area-inset-right))
    max(calc(12 * var(--qc-tune-u)), env(safe-area-inset-bottom))
    max(calc(12 * var(--qc-tune-u)), env(safe-area-inset-left));
  background: rgba(16, 18, 24, 0.94); touch-action: none;
}
@media (orientation: landscape) {
  .qc-tune-panel { inset: 0 0 0 auto; width: min(calc(480 * var(--qc-tune-u)), 62%); height: auto;
    padding-top: max(calc(12 * var(--qc-tune-u)), env(safe-area-inset-top)); }
}
.qc-tune-panel header { display: flex; align-items: center; justify-content: space-between;
  gap: calc(10 * var(--qc-tune-u)); grid-row: 1; }
.qc-tune-panel h2 { margin: 0; font-size: calc(18 * var(--qc-tune-u)); line-height: 1.1; }
.qc-tune-panel header p { display: flex; align-items: center; gap: calc(6 * var(--qc-tune-u));
  margin: calc(3 * var(--qc-tune-u)) 0 0; font-size: calc(13 * var(--qc-tune-u)); line-height: 1.15; }
.qc-tune-panel header b { flex: none; }
.qc-tune-panel button {
  min-height: calc(40 * var(--qc-tune-u)); padding: 0 calc(12 * var(--qc-tune-u)); border: 0;
  border-radius: calc(8 * var(--qc-tune-u)); background: #343b49; color: #fff; font: inherit;
  font-size: calc(14 * var(--qc-tune-u)); font-weight: 600; cursor: pointer; touch-action: manipulation;
}
.qc-tune-panel button:disabled { opacity: 0.45; cursor: default; }
.qc-tune-panel .qc-tune-load { flex: none; }
.qc-tune-tabs { display: flex; gap: calc(4 * var(--qc-tune-u)); overflow-x: auto; grid-row: 2; }
.qc-tune-panel .qc-tune-tabs button { flex: 1 0 auto; position: relative; background: none; }
.qc-tune-panel .qc-tune-tabs [aria-pressed='true'] { background: #3b6fd8; }
/* Something on that page isn't as it shipped, and orange when it's only just come in. */
.qc-tune-tabs .turned::after { content: ''; position: absolute; right: calc(4 * var(--qc-tune-u));
  top: calc(4 * var(--qc-tune-u)); width: calc(7 * var(--qc-tune-u));
  height: calc(7 * var(--qc-tune-u)); border-radius: 50%; background: #ff7a6b; }
.qc-tune-tabs .fresh::after { background: #ffb743; }
.qc-tune-dials { overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; grid-row: 3; }
.qc-tune-dials ul { margin: 0; padding: 0; list-style: none; }
.qc-tune-note { padding: calc(2 * var(--qc-tune-u)) calc(4 * var(--qc-tune-u)) calc(8 * var(--qc-tune-u));
  opacity: 0.8; font-size: calc(13 * var(--qc-tune-u)); }
.qc-tune-dial { display: flex; flex-wrap: wrap; margin-bottom: calc(6 * var(--qc-tune-u));
  padding: calc(6 * var(--qc-tune-u)) calc(10 * var(--qc-tune-u)) calc(2 * var(--qc-tune-u));
  border-radius: calc(10 * var(--qc-tune-u)); background: rgba(255, 255, 255, 0.07); }
.qc-tune-dial.fresh { box-shadow: inset 0 0 0 calc(2.5 * var(--qc-tune-u)) #ffb743; }
.qc-tune-dial > div:first-child { flex: 1 1 0; min-width: 0; padding-right: calc(10 * var(--qc-tune-u)); }
.qc-tune-dial b { display: block; line-height: 1.2; }
.qc-tune-dial small { display: block; opacity: 0.8; font-size: calc(12.5 * var(--qc-tune-u)); line-height: 1.2; }
.qc-tune-value { text-align: right; }
.qc-tune-value output { display: block; font-size: calc(18 * var(--qc-tune-u)); font-weight: 600;
  line-height: 1.15; font-variant-numeric: tabular-nums; }
.qc-tune-dial.turned output { color: #ff9c8f; }
.qc-tune-panel .qc-tune-own { min-height: calc(26 * var(--qc-tune-u)); padding: 0 calc(9 * var(--qc-tune-u));
  font-size: calc(12.5 * var(--qc-tune-u)); white-space: nowrap; }
.qc-tune-slide { flex: 0 0 100%; display: flex; align-items: center; gap: calc(8 * var(--qc-tune-u)); }
.qc-tune-panel .qc-tune-nudge { flex: none; width: calc(44 * var(--qc-tune-u)); padding: 0; background: none;
  font-size: calc(24 * var(--qc-tune-u)); line-height: 1; }
/* Wide enough for a thumb, with a mark where the game has it. Up and down still scrolls. */
.qc-tune-slide input { --thumb: calc(30 * var(--qc-tune-u)); appearance: none; flex: 1; min-width: 0;
  height: calc(44 * var(--qc-tune-u)); margin: 0; background: none; touch-action: pan-y; }
.qc-tune-slide input::-webkit-slider-runnable-track { height: calc(10 * var(--qc-tune-u));
  border-radius: calc(5 * var(--qc-tune-u)); background: linear-gradient(#fff, #fff) no-repeat
  calc(var(--thumb) / 2 + var(--own) * (100% - var(--thumb))) 0 / 3px 100%, #4a5364; }
.qc-tune-slide input::-moz-range-track { height: calc(10 * var(--qc-tune-u));
  border-radius: calc(5 * var(--qc-tune-u)); background: linear-gradient(#fff, #fff) no-repeat
  calc(var(--thumb) / 2 + var(--own) * (100% - var(--thumb))) 0 / 3px 100%, #4a5364; }
.qc-tune-slide input::-webkit-slider-thumb { appearance: none; width: var(--thumb); height: var(--thumb);
  margin-top: calc(-10 * var(--qc-tune-u)); border-radius: 50%; background: #5b8cf0; }
.qc-tune-slide input::-moz-range-thumb { width: var(--thumb); height: var(--thumb); border: 0;
  border-radius: 50%; background: #5b8cf0; }
.qc-tune-acts { display: flex; gap: calc(6 * var(--qc-tune-u)); grid-row: 4; }
.qc-tune-panel .qc-tune-acts button { flex: 1 1 auto; padding: 0 calc(4 * var(--qc-tune-u)); }
.qc-tune-panel .qc-tune-acts .qc-tune-done { background: #3b6fd8; }
`;
