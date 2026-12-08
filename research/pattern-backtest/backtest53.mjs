// backtest53: confluence on the app's own entry (research, not shipped).
// Base trade = Supertrend flip up with the ADX gate (ADX >= 20 and rising over 5 days), entry next open, exit on a daily close under the
// Supertrend line (the app's exit), 0.1% cost per side, point-in-time S&P 500, one open trade per stock. Same as backtest50's last signal.
// Question: do ideas where other signals also agree on the flip day do better than the rest? Each confluence factor is checked alone
// (with vs without), then by how many agree. Long side only.
//   trail      Smart Trail is up                       catcher   Trend Catcher rising and price above it
//   notStretch close not above the upper Reversal Zone  support   a swing-low level sits 0 to 2 ATR under the close (last 120 bars)
//   above200   close above the 200-day average          spyUp     SPY above its 200-day average
//   adx25      ADX >= 25                                volume    volume >= 1.2 x its 50-day average
//   rsiMid     RSI(14) between 50 and 70                nearHigh  close within 10% of the 252-day high
// Run from this folder: node backtest53.mjs
import { data, SPY, memberAt, stats, f2, mean, WARM, exitSim } from "./lib14.mjs";

const SPLIT = "2024-11-05", K = 5, LOOK = 120;
function kama(c, period) {
  const n = c.length, out = new Array(n).fill(NaN), fast = 2 / 3, slow = 2 / 31; out[period] = c[period];
  for (let i = period + 1; i < n; i++) { let path = 0; for (let j = i - period + 1; j <= i; j++) path += Math.abs(c[j] - c[j - 1]);
    const er = path > 0 ? Math.abs(c[i] - c[i - period]) / path : 0, sc = (er * (fast - slow) + slow) ** 2; out[i] = out[i - 1] + sc * (c[i] - out[i - 1]); }
  return out;
}
function smartTrailDir(S, mult) {
  const n = S.n, dir = new Array(n).fill(0); let d = 1, tr = NaN, ext = NaN;
  for (let i = 15; i < n; i++) { const a = S.atr14[i]; if (!(a > 0)) continue;
    if (!Number.isFinite(tr)) { d = 1; ext = S.c[i]; tr = ext - mult * a; }
    else if (d === 1) { ext = Math.max(ext, S.c[i]); tr = Math.max(tr, ext - mult * a); if (S.c[i] < tr) { d = -1; ext = S.c[i]; tr = ext + mult * a; } }
    else { ext = Math.min(ext, S.c[i]); tr = Math.min(tr, ext + mult * a); if (S.c[i] > tr) { d = 1; ext = S.c[i]; tr = ext - mult * a; } }
    dir[i] = d; }
  return dir;
}
for (const [sym, S] of data) {
  if (sym === "SPY") continue;
  S.kf = kama(S.c, 10); S.tdir = smartTrailDir(S, 2.5);
  S.pl = []; for (let i = K; i < S.n - K; i++) { let lo = true; for (let j = 1; j <= K; j++) if (!(S.l[i] < S.l[i - j] && S.l[i] < S.l[i + j])) { lo = false; break; } if (lo) S.pl.push(i); }
}
const spyUp = (S, t) => { const j = SPY.dateIdx.get(S.d[t]); return j !== undefined && SPY.c[j] > SPY.sma200[j]; };
const FACTORS = {
  trail: (S, t) => S.tdir[t] === 1,
  catcher: (S, t) => S.kf[t] > S.kf[t - 1] && S.c[t] > S.kf[t],
  notStretch: (S, t) => S.c[t] <= S.ema20[t] + 2.5 * S.atr14[t],
  support: (S, t) => { const a = S.atr14[t]; for (let q = S.pl.length - 1; q >= 0; q--) { const p = S.pl[q]; if (p > t - K - 1) continue; if (p < t - LOOK) break; const gap = (S.c[t] - S.l[p]) / a; if (gap >= 0 && gap <= 2) return true; } return false; },
  above200: (S, t) => S.c[t] > S.sma200[t],
  spyUp,
  adx25: (S, t) => S.adx[t] >= 25,
  volume: (S, t) => S.v[t] >= 1.2 * S.vol50[t],
  rsiMid: (S, t) => S.rsi14[t] >= 50 && S.rsi14[t] <= 70,
  nearHigh: (S, t) => S.c[t] >= 0.9 * S.hi252[t],
};
const NAMES = Object.keys(FACTORS);

const trades = [];
for (const [sym, S] of data) { if (sym === "SPY") continue; let busyUntil = -1;
  for (let t = WARM; t < S.n - 2; t++) { if (t <= busyUntil) continue;
    if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
    const r = exitSim(S, t, { st: true }); if (!r) continue; busyUntil = t + r.days;
    const f = {}; let count = 0; for (const k of NAMES) { let v = false; try { v = !!FACTORS[k](S, t); } catch {} f[k] = v; if (v) count++; }
    trades.push({ ...r, f, count, sym }); } }

const variance = a => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1); };
const welch = (a, b) => (a.length < 5 || b.length < 5) ? NaN : (mean(a) - mean(b)) / Math.sqrt(variance(a) / a.length + variance(b) / b.length);
const line = (name, tr, vs) => { const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), b = stats(tr.filter(r => r.date >= SPLIT));
  const t = vs ? welch(tr.map(r => r.ret), vs.map(r => r.ret)) : NaN;
  return `${name.padEnd(34)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% days ${f2(s.days, 0).padStart(3)} ${vs ? `t ${f2(t, 1).padStart(5)}` : "        "} | half1 ${f2(a.avg).padStart(6)}% n${a.n} half2 ${f2(b.avg).padStart(6)}% n${b.n}`; };

console.log(`Base: Supertrend flip + ADX gate, exit under the Supertrend line.`);
console.log(line("ALL flips", trades));
console.log(`\n--- each factor alone: with it vs without it (t = with vs without) ---`);
const single = [];
for (const k of NAMES) { const w = trades.filter(r => r.f[k]), wo = trades.filter(r => !r.f[k]);
  console.log(line(`${k}: WITH`, w, wo)); console.log(line(`${k}: without`, wo)); single.push({ k, w, wo, t: welch(w.map(r => r.ret), wo.map(r => r.ret)) }); }
console.log(`\n--- by how many of the ${NAMES.length} factors agree ---`);
for (const [lo, hi] of [[0, 3], [4, 5], [6, 7], [8, 10]]) console.log(line(`${lo}-${hi} agree`, trades.filter(r => r.count >= lo && r.count <= hi), trades));
console.log(`\n--- cumulative: at least N agree ---`);
for (const nn of [4, 5, 6, 7, 8]) console.log(line(`>= ${nn} agree`, trades.filter(r => r.count >= nn), trades.filter(r => r.count < nn)));
console.log(`\n--- the app's own overlay factors only (trail + catcher + notStretch + support) ---`);
const ov = ["trail", "catcher", "notStretch", "support"];
for (let m = 0; m <= 4; m++) console.log(line(`${m} of 4 overlay factors`, trades.filter(r => ov.filter(k => r.f[k]).length === m)));
console.log(line("all 4 overlay factors", trades.filter(r => ov.every(k => r.f[k])), trades.filter(r => !ov.every(k => r.f[k]))));
console.log(`\nTrials: ${NAMES.length} single factors + 4 count buckets + 5 cumulative + 6 overlay rows. Expect about ${Math.round((NAMES.length + 15) * 0.05)} with |t| > 2 by chance.`);
const best = single.filter(x => x.t > 2); console.log(`Single factors with t > 2: ${best.map(x => `${x.k} (t ${f2(x.t, 1)})`).join(", ") || "none"}`);
