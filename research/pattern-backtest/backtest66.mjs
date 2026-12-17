// backtest66: LuxAlgo's open "Smart Money Concepts" logic (ported to JS in third_party_luxalgo/smc_port.mjs, research only, kept out of git: CC BY-NC-SA 4.0) tested against random stocks.
//   node --max-old-space-size=12000 backtest66.mjs daily|4H|1H     data and control exactly as backtest65 (daily 20 years point-in-time S&P 500; 4H and 1H 3 years of hourly bars)
// Signals are the indicator's own events at its default settings (swing length 50, internal length 5, ATR order block filter, high/low mitigation), taken on the close of the bar they fire on, entry the next open:
//  Structure breaks, long on a bullish break and short on a bearish one, split into swing / internal and BOS / CHoCH (4 kinds). Stop = the opposite pivot level at the time of the break (the last swing low for a bullish break),
//    target 1R or 2R from the close of the break bar, 40-bar limit. Risk 0.5% to 25% of price times s (daily s = 1, intraday s = 14-bar ATR / price / 2%).
//  Order block returns (internal and swing): the first bar within 30 bars after the block is created whose low (high for bearish) reaches into the block before it is mitigated; stop = far edge of the block, target 1R or 2R.
// Each trade is compared with 5 random stocks at the same bar with the same stop and target distances (mirrored for shorts), averaged per day; t over days. 24 rows per time frame, 72 in all, so expect a few |t| near 2 by chance.
import { readFileSync } from "node:fs";
import { luxSMC } from "./third_party_luxalgo/smc_port.mjs";
const TF = process.argv[2] || "daily", HOLD = 40, NLIM = 30;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a";
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); }, tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = []; let key = null, cur = null; for (const r of rows) { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); key = k; } cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; } return out; }
function prepRows(rows) { const n = rows.length, S = { n, d: rows.map(r => r[0]), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c: rows.map(r => r[4]) };
  const tr = S.h.map((x, i) => i ? Math.max(x - S.l[i], Math.abs(x - S.c[i - 1]), Math.abs(S.l[i] - S.c[i - 1])) : x - S.l[i]); S.atr14 = new Array(n).fill(NaN); let sum = 0; for (let i = 0; i < n; i++) { sum += tr[i]; if (i >= 14) sum -= tr[i - 14]; if (i >= 13) S.atr14[i] = sum / 14; } return S; }
function finish(S) { const { n, h, l, c } = S, K = 5; S.pivH = new Array(n).fill(false); S.pivL = new Array(n).fill(false);
  for (let i = K; i < n - K; i++) { let hi = true, lo = true; for (let j = i - K; j <= i + K; j++) { if (j === i) continue; if (h[j] > h[i] || (j < i && h[j] === h[i])) hi = false; if (l[j] < l[i] || (j < i && l[j] === l[i])) lo = false; } S.pivH[i] = hi; S.pivL[i] = lo; }
  const cs = [0]; for (const x of c) cs.push(cs[cs.length - 1] + x); S.sma = (i, p) => i + 1 >= p ? (cs[i + 1] - cs[i + 1 - p]) / p : NaN; return S; }
function blocks(S, sOf) { const out = luxSMC(S), ev = [], { c, l, h } = S, ok = (t, stop, dir) => { const s = sOf(t), spct = Math.abs(c[t] - stop) / c[t]; return Number.isFinite(stop) && s > 0 && spct >= 0.005 * s && spct <= 0.25 * s && (dir === 1 ? stop < c[t] : stop > c[t]); };
  for (const b of out.breaks) { if (b.i < 120 || b.i >= S.n - HOLD - 3 || !ok(b.i, b.stop, b.dir)) continue; ev.push({ t: b.i, dir: b.dir, spct: Math.abs(c[b.i] - b.stop) / c[b.i], kind: `${b.internal ? "internal" : "swing"} ${b.tag}` }); }
  for (const o of out.blocks) { if (o.i < 120 || !(o.hi > o.lo)) continue; let t = -1; for (let q = o.i + 1; q <= o.i + NLIM && q < S.n - HOLD - 3; q++) { if (o.mit >= 0 && q >= o.mit) break; if (o.dir === 1 ? l[q] <= o.hi : h[q] >= o.lo) { t = q; break; } }
    if (t < 0) continue; const stop = o.dir === 1 ? o.lo : o.hi; if (!ok(t, stop, o.dir)) continue; ev.push({ t, dir: o.dir, spct: Math.abs(c[t] - stop) / c[t], kind: `${o.internal ? "internal" : "swing"} order block return` }); }
  return ev; }
function bracket(S, t, dir, spct, tpct, cost) { const e = t + 1; if (e + HOLD > S.n) return NaN; const en = S.o[e], stop = dir === 1 ? en * (1 - spct) : en * (1 + spct), tgt = dir === 1 ? en * (1 + tpct) : en * (1 - tpct), ret = x => dir * (x / en - 1);
  for (let k = e; k < e + HOLD; k++) { if (k > e && (dir === 1 ? S.o[k] <= stop : S.o[k] >= stop)) return ret(S.o[k]); if (dir === 1 ? S.l[k] <= stop : S.h[k] >= stop) return ret(stop); if (k > e && (dir === 1 ? S.o[k] >= tgt : S.o[k] <= tgt)) return ret(S.o[k]); if (dir === 1 ? S.h[k] >= tgt : S.l[k] <= tgt) return ret(tgt); }
  return ret(S.c[e + HOLD - 1]); }

const stocks = [], keyOf = []; let COST, SPLIT, label;
if (TF === "daily") { const lib = await import("./lib41.mjs"); COST = 0.001; SPLIT = "2017-01-01"; label = "daily, 20 years, point-in-time S&P 500"; lib.data.delete("QQQ");
  for (const [sym, S0] of lib.data) { if (sym === "SPY") continue; const S = finish({ n: S0.n, d: S0.d, o: S0.o, h: S0.h, l: S0.l, c: S0.c, atr14: S0.atr14 }); S.member = d => lib.memberAt(sym, d); S.bad = S0.hasBad; S.ev = blocks(S, () => 1).filter(e => e.t >= 260 && S.member(S.d[e.t]) && !S.bad(e.t - 255, e.t + 121) && S.c[e.t] >= 5); stocks.push(S); } }
else { COST = 0.0002; SPLIT = "2025-06-01"; label = `${TF}, 3 years of hourly bars, current S&P 500`; const raw = JSON.parse(readFileSync("bars_1h.json", "utf8"));
  for (const [sym, rows0] of Object.entries(raw)) { if (sym === "SPY" || rows0.length < 400) continue; if (rows0.some((r, i) => i && Math.abs(r[4] / rows0[i - 1][4] - 1) > 0.4)) continue;
    const vols = new Map(); for (const r of rows0) vols.set(r[0].slice(0, 10), (vols.get(r[0].slice(0, 10)) || 0) + r[5]); if (!(mean([...vols.values()]) >= 1e6)) continue;
    const S = finish(prepRows(TF === "4H" ? aggregate(rows0, 240) : rows0)); S.ev = blocks(S, t => Math.min(1.5, Math.max(0.1, S.atr14[t] / S.c[t] / 0.02))).filter(e => S.c[e.t] >= 50); stocks.push(S); } }
const pool = new Map(); stocks.forEach((S, si) => { for (let t = 260 < S.n ? (TF === "daily" ? 260 : 60) : 0; t < S.n - HOLD - 2; t++) if (TF === "daily" ? S.member(S.d[t]) && S.c[t] >= 5 : S.c[t] >= 50) { const k = S.d[t]; (pool.get(k) || pool.set(k, []).get(k)).push([si, t]); } });
let seed = 65; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log(`LuxAlgo SMC port, ${label}: ${stocks.length} stocks, ${stocks.reduce((s, S) => s + S.ev.length, 0)} signals.`);
const GRADES = ["swing CHoCH", "swing BOS", "internal CHoCH", "internal BOS", "swing order block return", "internal order block return"].map(k => [k, e => e.kind === k]);
const dayOf = k => k.slice(0, 10);
for (const dir of [1, -1]) for (const R of [1, 2]) { console.log(`\n=== ${dir === 1 ? "bullish signals, long" : "bearish signals, short"}, target ${R}R ===`);
  for (const [gname, pred] of GRADES) { const r = [], rnw = [], per = new Map(); let nEv = 0;
    stocks.forEach((S, si) => { for (const e of S.ev) { if (e.dir !== dir || !pred(e)) continue; nEv++; const v = bracket(S, e.t, dir, e.spct, R * e.spct, COST); if (!Number.isFinite(v)) continue; const pl = pool.get(S.d[e.t]); if (!pl) continue; const cs = [];
        for (let k = 0; k < 5; k++) { const [s2, t2] = pl[Math.floor(rnd() * pl.length)], u = bracket(stocks[s2], t2, dir, e.spct, R * e.spct, COST); if (Number.isFinite(u)) cs.push(u); } if (!cs.length) continue;
        r.push((v - 2 * COST) * 100); rnw.push(cs.filter(x => x - 2 * COST > 0).length / cs.length); const day = dayOf(S.d[e.t]); let p = per.get(day); if (!p) per.set(day, p = [0, 0]); p[0] += (v - mean(cs)) * 100; p[1]++; } });
    if (r.length < 30) { console.log(`${gname.padEnd(40)} only ${r.length} events`); continue; } const a = [], b = []; for (const [day, p] of per) (day >= SPLIT ? b : a).push(p[0] / p[1]); const all = a.concat(b);
    console.log(`${gname.padEnd(40)} n ${String(r.length).padStart(6)} win ${f2(r.filter(x => x > 0).length / r.length * 100, 1).padStart(5)}% avg ${f2(mean(r)).padStart(6)}% | random win ${f2(mean(rnw) * 100, 1).padStart(5)}% | edge ${f2(mean(all)).padStart(6)}% (t ${f2(tstat(all), 1).padStart(5)}, ${per.size} days) | first half ${f2(mean(a))}% (t ${f2(tstat(a), 1)}) | second ${f2(mean(b))}% (t ${f2(tstat(b), 1)})`); } }
