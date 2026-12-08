// backtest52: support / resistance bounce (research, not shipped). Same rules as backtest50: point-in-time S&P 500, signal at the close,
// entry next open, 0.1% cost per side, one open trade per stock and signal, every row compared with a control of ALL member stock-days
// under the same exit rule (and with the same trend side: above the 200-day average for longs, below it for shorts).
// Levels: swing pivots (a low lower than the 5 bars either side; known only 5 bars later, so no look-ahead), the last 120 bars.
// Long  = a bar's low reaches a support level (within 0.3 ATR above, 0.7 ATR below), closes back above it on an up bar, and the
//         previous close was still above it. Short = the mirror at resistance. "touches" = pivots within 0.5 ATR of the level.
// Run from this folder: node backtest52.mjs
import { data, memberAt, stats, f2, mean, COST, WARM } from "./lib14.mjs";

const SPLIT = "2024-11-05", K = 5, LOOK = 120;
const P = { TRAIL_ATR: 2.5, TOUCH_ATR: 0.5, ABOVE: 0.3, BELOW: 0.7 };

function smartTrail(S, mult) {
  const n = S.n, dir = new Array(n).fill(0); let d = 1, tr = NaN, ext = NaN;
  for (let i = 15; i < n; i++) {
    const a = S.atr14[i]; if (!(a > 0)) continue;
    if (!Number.isFinite(tr)) { d = 1; ext = S.c[i]; tr = ext - mult * a; }
    else if (d === 1) { ext = Math.max(ext, S.c[i]); tr = Math.max(tr, ext - mult * a); if (S.c[i] < tr) { d = -1; ext = S.c[i]; tr = ext + mult * a; } }
    else { ext = Math.min(ext, S.c[i]); tr = Math.min(tr, ext + mult * a); if (S.c[i] > tr) { d = 1; ext = S.c[i]; tr = ext - mult * a; } }
    dir[i] = d;
  }
  return dir;
}
for (const [sym, S] of data) {
  if (sym === "SPY") continue;
  S.tdir = smartTrail(S, P.TRAIL_ATR);
  const lows = [], highs = [];
  for (let i = K; i < S.n - K; i++) {
    let lo = true, hi = true;
    for (let j = 1; j <= K; j++) { if (!(S.l[i] < S.l[i - j] && S.l[i] < S.l[i + j])) lo = false; if (!(S.h[i] > S.h[i - j] && S.h[i] > S.h[i + j])) hi = false; }
    if (lo) lows.push(i); if (hi) highs.push(i);
  }
  S.pl = lows; S.ph = highs;
}

// Returns { level, touches } of the best level the bar tests, or null. dir 1 = support bounce, -1 = resistance rejection.
function levelSignal(S, t, dir) {
  const a = S.atr14[t]; if (!(a > 0)) return null;
  const piv = dir === 1 ? S.pl : S.ph, v = dir === 1 ? S.l : S.h;
  let best = null;
  for (let q = piv.length - 1; q >= 0; q--) {
    const p = piv[q]; if (p > t - K - 1) continue; if (p < t - LOOK) break;
    const L = v[p];
    if (dir === 1) {
      if (!(S.l[t] <= L + P.ABOVE * a && S.l[t] >= L - P.BELOW * a && S.c[t] > L && S.c[t] > S.o[t] && S.c[t - 1] > L)) continue;
    } else {
      if (!(S.h[t] >= L - P.ABOVE * a && S.h[t] <= L + P.BELOW * a && S.c[t] < L && S.c[t] < S.o[t] && S.c[t - 1] < L)) continue;
    }
    let touches = 0; for (const p2 of piv) if (p2 <= t - K - 1 && p2 >= t - LOOK && Math.abs(v[p2] - L) <= P.TOUCH_ATR * a) touches++;
    if (!best || touches > best.touches) best = { level: L, touches };
  }
  return best;
}

const SIGNALS = {
  "Support bounce (long)": { dir: 1 },
  "Resistance rejection (short)": { dir: -1 },
};
const FILTERS = {
  "none": () => true,
  "trend side (200d)": (S, t, dir) => dir === 1 ? S.c[t] > S.sma200[t] : S.c[t] < S.sma200[t],
  "Supertrend with it": (S, t, dir) => S.st[t] === dir,
  "200d + Supertrend": (S, t, dir) => (dir === 1 ? S.c[t] > S.sma200[t] : S.c[t] < S.sma200[t]) && S.st[t] === dir,
  "200d + Smart Trail": (S, t, dir) => (dir === 1 ? S.c[t] > S.sma200[t] : S.c[t] < S.sma200[t]) && S.tdir[t] === dir,
  "2+ touches": (S, t, dir, sg) => sg.touches >= 2,
  "2+ touches + 200d": (S, t, dir, sg) => sg.touches >= 2 && (dir === 1 ? S.c[t] > S.sma200[t] : S.c[t] < S.sma200[t]),
};
const EXITS = {
  "Hold 5 days": { kind: "hold", n: 5 },
  "Hold 10 days": { kind: "hold", n: 10 },
  "1.5 ATR stop / 3 ATR target, 10d": { kind: "bracket", stop: 1.5, tgt: 3, n: 10 },
  "Level stop (0.5 ATR past it) / 2R target, 15d": { kind: "level", n: 15 },
};
// sg may be null for controls: the level exit then falls back to 1.5 ATR / 2R so the control is comparable.
function simulate(S, t, X, dir, sg) {
  const e = t + 1; if (e >= S.n) return null; const entry = S.o[e]; if (!(entry > 0)) return null;
  const cap = X.n; if (e + cap >= S.n) return null;
  const a = S.atr14[t]; let exit = NaN, days = cap, stop = NaN, tgt = NaN;
  if (X.kind === "bracket") { stop = entry - dir * X.stop * a; tgt = entry + dir * X.tgt * a; }
  else if (X.kind === "level") {
    stop = sg ? sg.level - dir * 0.5 * a : entry - dir * 1.5 * a;
    const risk = dir * (entry - stop); if (!(risk > 0)) return null;
    tgt = entry + dir * 2 * risk;
  }
  if (X.kind === "hold") { exit = S.c[e + X.n - 1]; days = X.n; }
  else {
    for (let k = e; k < e + X.n; k++) {
      if (dir === 1) {
        if (S.l[k] <= stop) { exit = Math.min(stop, S.o[k]); days = k - e + 1; break; }
        if (S.h[k] >= tgt) { exit = Math.max(tgt, S.o[k]); days = k - e + 1; break; }
      } else {
        if (S.h[k] >= stop) { exit = Math.max(stop, S.o[k]); days = k - e + 1; break; }
        if (S.l[k] <= tgt) { exit = Math.min(tgt, S.o[k]); days = k - e + 1; break; }
      }
    }
    if (!Number.isFinite(exit)) { exit = S.c[e + X.n - 1]; days = X.n; }
  }
  return { ret: (dir * (exit / entry - 1) - 2 * COST) * 100, days, date: S.d[e] };
}

const variance = a => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1); };
const welch = (a, b) => { if (a.length < 5 || b.length < 5) return NaN; return (mean(a) - mean(b)) / Math.sqrt(variance(a) / a.length + variance(b) / b.length); };
let trials = 0; const out = [];
for (const [xName, X] of Object.entries(EXITS)) {
  const ctl = { 1: [], [-1]: [] };
  for (const [sym, S] of data) { if (sym === "SPY") continue;
    for (let t = WARM; t < S.n - 2; t += 5) { if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
      for (const dir of [1, -1]) { if (!(dir === 1 ? S.c[t] > S.sma200[t] : S.c[t] < S.sma200[t])) continue; const r = simulate(S, t, X, dir, null); if (r) ctl[dir].push(r); } } }
  console.log(`\n=== EXIT: ${xName} ===`);
  for (const dir of [1, -1]) { const cs = stats(ctl[dir]); console.log(`control ${dir === 1 ? "long above 200d " : "short below 200d"} n=${cs.n} win ${f2(cs.win, 1)}% avg ${f2(cs.avg)}%`); }
  for (const [sName, { dir }] of Object.entries(SIGNALS)) for (const [fName, flt] of Object.entries(FILTERS)) {
    trials++; const tr = [], control = ctl[dir];
    for (const [sym, S] of data) { if (sym === "SPY") continue; let busyUntil = -1;
      for (let t = WARM; t < S.n - 2; t++) { if (t <= busyUntil) continue;
        if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
        const sg = levelSignal(S, t, dir); if (!sg || !flt(S, t, dir, sg)) continue;
        const r = simulate(S, t, X, dir, sg); if (!r) continue; busyUntil = t + r.days; tr.push(r); } }
    if (tr.length < 30) continue;
    const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), b = stats(tr.filter(r => r.date >= SPLIT)), cm = mean(control.map(r => r.ret));
    const t = welch(tr.map(r => r.ret), control.map(r => r.ret));
    out.push({ xName, sName, fName, s, a, b, t, dAvg: s.avg - cm });
    console.log(`${sName.slice(0, 30).padEnd(30)} [${fName.slice(0, 20).padEnd(20)}] n=${String(s.n).padStart(5)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% (vs ctl ${f2(s.avg - cm).padStart(6)}, t ${f2(t, 1).padStart(5)}) | half1 ${f2(a.avg).padStart(6)}% n${a.n}  half2 ${f2(b.avg).padStart(6)}% n${b.n}`);
  }
}
console.log(`\nTrials run: ${trials} (signals 2 x filters ${Object.keys(FILTERS).length} x exits ${Object.keys(EXITS).length}). Expect about ${(trials * 0.05).toFixed(0)} cells with |t| > 2 by chance alone.`);
const good = out.filter(r => r.t > 3 && r.a.avg > 0 && r.b.avg > 0 && r.dAvg > 0);
console.log(`Cells with t > 3, both halves positive, and above the control: ${good.length}`);
for (const r of good.sort((x, y) => y.t - x.t).slice(0, 15)) console.log(`  ${r.sName} [${r.fName}] ${r.xName}: avg ${f2(r.s.avg)}% win ${f2(r.s.win, 1)}% n=${r.s.n} t ${f2(r.t, 1)}`);
