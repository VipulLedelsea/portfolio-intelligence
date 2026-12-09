// backtest50: our own "signals and overlays" style toolkit, long side only (research, not shipped).
// LuxAlgo's Signals & Overlays is closed source, so these are OUR rules built from its public description, not a copy:
//   Trend Catcher / Tracer  = Kaufman adaptive moving average (fast / slow)
//   Smart Trail             = ratcheting ATR trail on closes (flips when a close crosses it)
//   Reversal Zones          = EMA20 +- ZONE_ATR x ATR14
//   Confirmation (strong+)  = Trend Catcher turns up while price is above the Smart Trail
//   Confirmation (normal)   = a retracement ends inside an uptrend (close back over EMA10 after >= 2 closes under it)
//   Contrarian (bottom)     = close under the lower Reversal Zone with RSI14 < 30 (strong+: RSI2 < 5)
// Point-in-time S&P 500, signal at the close, entry next open, 0.1% cost per side, one open trade per stock and signal.
// Every row is compared with a control of ALL member stock-days under the same exit rule (and with the app's own Supertrend flip).
// Run from this folder: node backtest50.mjs
import { data, memberAt, stats, f2, mean, COST, WARM } from "./lib14.mjs";

const SPLIT = "2024-11-05";
const P = { TRAIL_ATR: 2.5, KAMA_FAST_N: 10, KAMA_SLOW_N: 30, ZONE_ATR: 2.5, ADX_MIN: 25 };

// ---- indicators on each stock ----
function kama(c, period) {
  const n = c.length, out = new Array(n).fill(NaN), fast = 2 / 3, slow = 2 / 31;
  out[period] = c[period];
  for (let i = period + 1; i < n; i++) {
    let path = 0; for (let j = i - period + 1; j <= i; j++) path += Math.abs(c[j] - c[j - 1]);
    const er = path > 0 ? Math.abs(c[i] - c[i - period]) / path : 0, sc = (er * (fast - slow) + slow) ** 2;
    out[i] = out[i - 1] + sc * (c[i] - out[i - 1]);
  }
  return out;
}
function smartTrail(S, mult) {
  const n = S.n, trail = new Array(n).fill(NaN), dir = new Array(n).fill(0); let d = 1, tr = NaN, ext = NaN;
  for (let i = 15; i < n; i++) {
    const a = S.atr14[i]; if (!(a > 0)) continue;
    if (!Number.isFinite(tr)) { d = 1; ext = S.c[i]; tr = ext - mult * a; }
    else if (d === 1) { ext = Math.max(ext, S.c[i]); tr = Math.max(tr, ext - mult * a); if (S.c[i] < tr) { d = -1; ext = S.c[i]; tr = ext + mult * a; } }
    else { ext = Math.min(ext, S.c[i]); tr = Math.min(tr, ext + mult * a); if (S.c[i] > tr) { d = 1; ext = S.c[i]; tr = ext - mult * a; } }
    trail[i] = tr; dir[i] = d;
  }
  return { trail, dir };
}
for (const [sym, S] of data) {
  if (sym === "SPY") continue;
  S.kf = kama(S.c, P.KAMA_FAST_N); S.ks = kama(S.c, P.KAMA_SLOW_N);
  const t = smartTrail(S, P.TRAIL_ATR); S.trail = t.trail; S.tdir = t.dir;
}

// ---- signals (long): fn(S, t) at the close of bar t ----
const slope = (a, i) => a[i] - a[i - 1];
const SIGNALS = {
  "Confirmation strong+ (Catcher turns up, above Trail)": (S, t) => slope(S.kf, t) > 0 && slope(S.kf, t - 1) <= 0 && S.c[t] > S.kf[t] && S.tdir[t] === 1,
  "Confirmation normal (retracement ends in uptrend)": (S, t) => S.c[t] > S.ema10[t] && S.c[t - 1] < S.ema10[t - 1] && S.c[t - 2] < S.ema10[t - 2] && S.c[t] > S.ks[t] && slope(S.ks, t) > 0,
  "Contrarian bottom (under lower zone, RSI14<30)": (S, t) => S.c[t] < S.ema20[t] - P.ZONE_ATR * S.atr14[t] && S.rsi14[t] < 30,
  "Contrarian bottom strong+ (RSI2<5 too)": (S, t) => S.c[t] < S.ema20[t] - P.ZONE_ATR * S.atr14[t] && S.rsi14[t] < 30 && S.rsi2[t] < 5,
  "Trail flips up": (S, t) => S.tdir[t] === 1 && S.tdir[t - 1] === -1,
  "Supertrend flip + ADX gate (the app's entry)": (S, t) => S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5],
};
// filters taken from the overlays (applied on top of a signal)
const FILTERS = {
  "none": () => true,
  "Trail up": (S, t) => S.tdir[t] === 1,
  "Catcher up": (S, t) => slope(S.kf, t) > 0 && S.c[t] > S.kf[t],
  "Trend strength (ADX>=25)": (S, t) => S.adx[t] >= P.ADX_MIN,
  "above 200d": (S, t) => S.c[t] > S.sma200[t],
};
// ---- exits ----
const EXITS = {
  "Trail exit (close under Smart Trail)": { kind: "trail" },
  "Hold 5 days": { kind: "hold", n: 5 },
  "Hold 10 days": { kind: "hold", n: 10 },
  "1.5 ATR stop / 3 ATR target, 10d": { kind: "bracket", stop: 1.5, tgt: 3, n: 10 },
};
function simulate(S, t, X) {
  const e = t + 1; if (e >= S.n) return null; const entry = S.o[e]; if (!(entry > 0)) return null;
  const cap = X.kind === "trail" ? 120 : X.n; if (e + cap >= S.n) return null;
  let exit = NaN, days = cap;
  if (X.kind === "hold") { exit = S.c[e + X.n - 1]; days = X.n; }
  else if (X.kind === "trail") {
    for (let k = e; k < e + cap; k++) { if (S.tdir[k] === -1) { exit = S.o[k + 1]; days = k + 1 - e + 1; break; } }
    if (!Number.isFinite(exit)) { exit = S.c[e + cap - 1]; days = cap; }
  } else {
    const a = S.atr14[t], stop = entry - X.stop * a, tgt = entry + X.tgt * a;
    for (let k = e; k < e + X.n; k++) {
      if (S.l[k] <= stop) { exit = Math.min(stop, S.o[k]); days = k - e + 1; break; }
      if (S.h[k] >= tgt) { exit = Math.max(tgt, S.o[k]); days = k - e + 1; break; }
    }
    if (!Number.isFinite(exit)) { exit = S.c[e + X.n - 1]; days = X.n; }
  }
  return { ret: (exit / entry - 1 - 2 * COST) * 100, days, date: S.d[e] };
}

// ---- run ----
const welch = (a, b) => { if (a.length < 5 || b.length < 5) return NaN; const va = variance(a), vb = variance(b); return (mean(a) - mean(b)) / Math.sqrt(va / a.length + vb / b.length); };
function variance(a) { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1); }
const NAMES = Object.keys(SIGNALS), FN = Object.keys(FILTERS), XN = Object.keys(EXITS);
let trials = 0;
const out = [];
for (const [xName, X] of Object.entries(EXITS)) {
  // control: every member stock-day (stride 5), same exit
  const control = [], controlUp = [];
  for (const [sym, S] of data) { if (sym === "SPY") continue;
    for (let t = WARM; t < S.n - 2; t += 5) { if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue; const r = simulate(S, t, X); if (!r) continue; control.push(r); if (S.c[t] > S.sma200[t]) controlUp.push(r); } }
  const cs = stats(control), cu = stats(controlUp);
  console.log(`\n=== EXIT: ${xName} ===`);
  console.log(`control all stock-days        n=${cs.n} win ${f2(cs.win, 1)}% avg ${f2(cs.avg)}%  days ${f2(cs.days, 1)}`);
  console.log(`control above 200d            n=${cu.n} win ${f2(cu.win, 1)}% avg ${f2(cu.avg)}%`);
  for (const sName of NAMES) for (const fName of FN) {
    trials++;
    const tr = []; const sig = SIGNALS[sName], flt = FILTERS[fName];
    for (const [sym, S] of data) { if (sym === "SPY") continue; let busyUntil = -1;
      for (let t = WARM; t < S.n - 2; t++) { if (t <= busyUntil) continue;
        let ok = false; try { ok = sig(S, t) && flt(S, t); } catch { ok = false; } if (!ok) continue;
        if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
        const r = simulate(S, t, X); if (!r) continue; busyUntil = t + r.days; tr.push(r); } }
    if (tr.length < 30) continue;
    const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), b = stats(tr.filter(r => r.date >= SPLIT));
    const t = welch(tr.map(r => r.ret), controlUp.map(r => r.ret));
    out.push({ xName, sName, fName, s, a, b, t, dAvg: s.avg - cu.avg });
    console.log(`${sName.slice(0, 50).padEnd(50)} [${fName.slice(0, 24).padEnd(24)}] n=${String(s.n).padStart(5)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% (vs 200d ctl ${f2(s.avg - cu.avg).padStart(6)}, t ${f2(t, 1).padStart(5)}) | half1 ${f2(a.avg).padStart(6)}% n${a.n}  half2 ${f2(b.avg).padStart(6)}% n${b.n}`);
  }
}
console.log(`\nTrials run: ${trials} (signals ${NAMES.length} x filters ${FN.length} x exits ${XN.length}). Expect about ${(trials * 0.05).toFixed(0)} cells with |t| > 2 by chance alone.`);
const good = out.filter(r => r.t > 3 && r.a.avg > 0 && r.b.avg > 0 && r.dAvg > 0);
console.log(`Cells with t > 3, both halves positive, and above the 200d control: ${good.length}`);
for (const r of good.sort((x, y) => y.t - x.t).slice(0, 15)) console.log(`  ${r.sName} [${r.fName}] ${r.xName}: avg ${f2(r.s.avg)}% win ${f2(r.s.win, 1)}% n=${r.s.n} t ${f2(r.t, 1)}`);
