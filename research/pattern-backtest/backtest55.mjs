// backtest55: does a "buy only above this price" follow-through trigger beat buying the next open? (research, not shipped)
// Base trade = daily Supertrend flip up with the ADX gate (the app's entry, 476 flips). Instead of entering at the next open, a buy-stop
// sits at a trigger price for up to 5 sessions after the flip day; it fills when the high reaches it (at the higher of the trigger and that
// day's open), and is cancelled if the Supertrend flips back down first. Exit: a daily close under the Supertrend line, next open.
// 0.1% cost per side, point-in-time S&P 500. Each variant is shown next to the same flips bought at the next open (the "same flips" line),
// so the question is "does waiting for the trigger pick better entries, and what does it cost in missed trades?"
// Run from this folder: node backtest55.mjs
import { data, memberAt, stats, f2, mean, COST, WARM, exitSim } from "./lib14.mjs";

const SPLIT = "2024-11-05", WAIT = 5;
const TRIGGERS = {
  "flip-day high": (S, t) => S.h[t],
  "flip close + 0.5 ATR": (S, t) => S.c[t] + 0.5 * S.atr14[t],
  "flip close + 1 ATR": (S, t) => S.c[t] + 1.0 * S.atr14[t],
  "flip close + 0.25 ATR": (S, t) => S.c[t] + 0.25 * S.atr14[t],
};
function fromFill(S, k, fill) { // enter on day k at `fill`; exit on the first daily close under the Supertrend line
  for (let j = k; j < Math.min(S.n - 1, k + 120); j++) if (S.st[j] === -1) return { ret: (S.o[j + 1] / fill - 1 - 2 * COST) * 100, days: j + 1 - k + 1, date: S.d[k] };
  return null;
}
const rows = {}; const base = [], filledBase = {}; for (const k of Object.keys(TRIGGERS)) { rows[k] = []; filledBase[k] = []; }
let flips = 0; const missed = {}; for (const k of Object.keys(TRIGGERS)) missed[k] = [];
for (const [sym, S] of data) { if (sym === "SPY") continue; let busy = -1;
  for (let t = WARM; t < S.n - WAIT - 3; t++) { if (t <= busy) continue;
    if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
    const b = exitSim(S, t, { st: true }); if (!b) continue; busy = t + b.days; flips++; base.push(b);
    for (const [name, fn] of Object.entries(TRIGGERS)) {
      const trig = fn(S, t); let done = false;
      for (let k = t + 1; k <= t + WAIT && !done; k++) {
        if (S.st[k] === -1) break;                       // the trend flipped back: cancel
        if (S.h[k] >= trig) { const r = fromFill(S, k, Math.max(trig, S.o[k])); if (r) { rows[name].push(r); filledBase[name].push(b); } done = true; }
      }
      if (!done) missed[name].push(b);
    } } }
const line = (name, tr) => { const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), c = stats(tr.filter(r => r.date >= SPLIT));
  return `${name.padEnd(40)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% days ${f2(s.days, 0).padStart(3)} | half1 ${f2(a.avg).padStart(6)}% n${a.n} half2 ${f2(c.avg).padStart(6)}% n${c.n}`; };
console.log(`Flips (daily Supertrend + ADX gate): ${flips}`);
console.log(line("Buy the next open (the app's way)", base));
for (const name of Object.keys(TRIGGERS)) {
  console.log(`\n--- buy-stop at ${name}, up to ${WAIT} sessions ---`);
  console.log(`filled ${rows[name].length} of ${flips} (${f2(rows[name].length / flips * 100, 0)}%)`);
  console.log(line("  trigger entry", rows[name]));
  console.log(line("  same flips, next open", filledBase[name]));
  console.log(line("  flips the trigger never filled (skipped)", missed[name]));
}

// ---- Follow-through as a warning, not an entry: buy the next open as usual, but leave at the close of session t+5 if price never got back above the flip-day high ----
{
  const rule = [], same = []; let cut = 0;
  for (const [sym, S] of data) { if (sym === "SPY") continue; let busy = -1;
    for (let t = WARM; t < S.n - WAIT - 3; t++) { if (t <= busy) continue;
      if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
      if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
      const b = exitSim(S, t, { st: true }); if (!b) continue; busy = t + b.days;
      let reached = false; for (let k = t + 1; k <= t + WAIT; k++) if (S.h[k] > S.h[t]) { reached = true; break; }
      const entry = S.o[t + 1];
      if (!reached && b.days > WAIT) { cut++; rule.push({ ret: (S.c[t + WAIT] / entry - 1 - 2 * COST) * 100, days: WAIT, date: b.date }); } else rule.push(b);
      same.push(b); } }
  console.log(`\n--- warning rule: buy the next open, leave at the close of session ${WAIT} if the flip-day high was never beaten ---`);
  console.log(`rule applied to ${cut} of ${same.length} flips`);
  console.log(line("  with the rule", rule)); console.log(line("  without (app's way)", same));
}
