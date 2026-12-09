// backtest57: does a stock-selection rule improve the Supertrend flip? (research, not shipped)
// Base trade = daily Supertrend flip up with the ADX gate (ADX >= 20 and rising over 5 days), next-open entry, exit on a daily close under the Supertrend line
// (the app's way), 0.1% cost per side, point-in-time S&P 500 members, one open trade per stock, 2006-2026 (lib41, Yahoo bars adjusted for splits AND dividends).
// Rules tested at the signal date: a minimum price (adjusted close, so old prices read lower than they were: the 2016+ column is the fairer one), and the stock's
// rank in its GICS sector by 50-day average dollar volume among that day's members (a stand-in for "top N by size": market caps are not in the data).
// Each rule is compared with the trades it excludes (Welch t) and with the all-trades base, with 2006-2015 and 2016-2026 shown separately.   node backtest57.mjs
import { data, memberAt, secOf, stats, f2, mean, WARM, exitSim } from "./lib41.mjs";
const SPLIT = "2016-01-01";
const stocks = [...data].filter(([s]) => s !== "SPY");
for (const [, S] of stocks) { S.dv50 = new Array(S.n).fill(NaN); let sum = 0; for (let i = 0; i < S.n; i++) { sum += S.c[i] * S.v[i]; if (i >= 50) sum -= S.c[i - 50] * S.v[i - 50]; if (i >= 49) S.dv50[i] = sum / 50; } }
const rankCache = new Map();
function ranks(date) {
  let r = rankCache.get(date); if (r) return r;
  const bySec = new Map(), all = [];
  for (const [sym, S] of stocks) { const i = S.dateIdx.get(date); if (i === undefined || !(S.dv50[i] > 0) || !memberAt(sym, date)) continue; const sec = secOf(sym) || "?"; (bySec.get(sec) || bySec.set(sec, []).get(sec)).push([sym, S.dv50[i]]); all.push([sym, S.dv50[i]]); }
  r = { sec: new Map(), all: new Map(), size: new Map() };
  for (const [sec, list] of bySec) { list.sort((a, b) => b[1] - a[1]); list.forEach(([sym], k) => r.sec.set(sym, k + 1)); r.size.set(sec, list.length); }
  all.sort((a, b) => b[1] - a[1]); all.forEach(([sym], k) => r.all.set(sym, k + 1));
  rankCache.set(date, r); if (rankCache.size > 400) rankCache.clear();
  return r;
}

const trades = [];
for (const [sym, S] of stocks) { let busyUntil = -1;
  for (let t = WARM; t < S.n - 2; t++) { if (t <= busyUntil) continue;
    if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
    const r = exitSim(S, t, { st: true }); if (!r) continue; busyUntil = t + r.days;
    const rk = ranks(S.d[t]); trades.push({ ...r, sym, price: S.c[t], secRank: rk.sec.get(sym) ?? 999, allRank: rk.all.get(sym) ?? 999, secSize: rk.size.get(secOf(sym) || "?") || 0 }); } }

const variance = a => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1); };
const welch = (a, b) => (a.length < 5 || b.length < 5) ? NaN : (mean(a) - mean(b)) / Math.sqrt(variance(a) / a.length + variance(b) / b.length);
const row = (name, tr, vs) => { const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), b = stats(tr.filter(r => r.date >= SPLIT)), t = vs ? welch(tr.map(r => r.ret), vs.map(r => r.ret)) : NaN;
  return `${name.padEnd(30)} n=${String(s.n).padStart(5)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% days ${f2(s.days, 0).padStart(3)}${vs ? ` t ${f2(t, 1).padStart(5)}` : "        "} | 2006-15 ${f2(a.avg).padStart(6)}% n${String(a.n).padStart(4)} | 2016-26 ${f2(b.avg).padStart(6)}% n${String(b.n).padStart(4)}`; };
const cut = (label, keepFn) => { const keep = trades.filter(keepFn), out = trades.filter(r => !keepFn(r)); console.log(row(label, keep, out), `| excluded ${f2(mean(out.map(r => r.ret)))}% n${out.length}`); };
console.log(`Base: Supertrend flip + ADX gate, exit under the Supertrend line, ${trades.length} trades. t = kept vs excluded.`);
console.log(row("ALL flips", trades));
console.log(`\n--- minimum price (adjusted close) ---`);
for (const p of [10, 20, 50, 100]) cut(`price >= $${p}`, r => r.price >= p);
console.log(`\n--- rank in own sector by 50-day dollar volume (at the signal date) ---`);
for (const n of [20, 30, 50, 75, 100]) cut(`sector top ${n}`, r => r.secRank <= n);
console.log(`\n--- rank in the whole index by dollar volume ---`);
for (const n of [100, 200, 300]) cut(`index top ${n}`, r => r.allRank <= n);
console.log(`\n--- combined: price >= $50 and sector top N ---`);
for (const n of [50, 100]) cut(`$50+ and sector top ${n}`, r => r.price >= 50 && r.secRank <= n);
console.log(`\n--- by sector-rank bucket (is bigger better?) ---`);
for (const [lo, hi] of [[1, 10], [11, 25], [26, 50], [51, 999]]) console.log(row(`sector rank ${lo}-${hi === 999 ? "end" : hi}`, trades.filter(r => r.secRank >= lo && r.secRank <= hi)));
const sz = trades.filter(r => r.secSize > 0).map(r => r.secSize).sort((a, b) => a - b);
console.log(`\nSector sizes on signal dates (members with data): median ${sz[sz.length >> 1]}, 90th percentile ${sz[Math.floor(sz.length * 0.9)]}, max ${sz.at(-1)}. A "top 100" cut excludes nothing when every sector is under 100.`);
