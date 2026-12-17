// backtest65: order blocks built from LuxAlgo's published description (library concept "bullish/bearish order block"), tested against random stocks (research only).
//   node --max-old-space-size=12000 backtest65.mjs daily|4H|1H     daily = 20 years, point-in-time S&P 500 (lib41); 4H and 1H = 3 years of hourly bars (current S&P 500, price >= $50, average volume >= 1M)
// Rules, fixed before any result was seen (all from the description: displacement first, then the last opposite candle, zone = that candle's full high-low range, entry on the first return into the zone, stop beyond the far edge):
//  Bullish block: bar j is a displacement bar when it closes up, its range is at least 1.5 x ATR(14) of the bar before it, its body is at least 60% of its range, and it closes above the last confirmed swing high (5 bars each side)
//    after the previous close was at or under it (a break of structure). The block is the nearest down-closing bar among the 5 bars before j; zone = its high to low. Bearish is the mirror.
//  The block dies if a bar closes through its far edge before the return. The first bar t (j+1 to j+30) whose range reaches into the zone and that closes inside or beyond the near edge but not through the far edge is the signal;
//    entry is the next bar's open, stop = the zone's far edge, target = 1R or 2R from the close of t (R = distance to the stop), 40-bar limit, costs 0.1% a side daily and 0.02% intraday.
//  Risk (zone far edge to close) must be 0.5% to 25% of price times s on daily s = 1; intraday s = 14-bar ATR / price / 2%, as in backtest64.
//  Grades from the description (tested as filters, the first two are the pre-set main tests, the rest are exploratory): all blocks; sweep (the block bar's low, or high for bearish, ran the lowest low / highest high of the prior 10 bars);
//    fair value gap in the displacement bar's leg (its low above the high two bars earlier; mirrored); sweep + gap ("grade A"); with the 50-bar trend (close beyond the 50-bar average); discount/premium (bullish block in the lower half of the 50-bar range).
// Each trade is compared with 5 random stocks at the same bar with the same stop and target distances (mirrored for shorts), averaged per day; t is over days.
import { readFileSync } from "node:fs";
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
// returns events { t, dir, spct, grade bits }
function blocks(S, sOf) { const { o, h, l, c, n, atr14 } = S, ev = [], K = 5; let lastH = -1, lastL = -1;
  for (let j = 60; j < n - HOLD - NLIM - 3; j++) {
    if (S.pivH[j - K]) lastH = j - K; if (S.pivL[j - K]) lastL = j - K; const a = atr14[j - 1], rng = h[j] - l[j]; if (!(a > 0) || rng < 1.5 * a) continue;
    for (const dir of [1, -1]) {
      if (dir === 1 ? !(c[j] > o[j] && c[j] - o[j] >= 0.6 * rng && lastH >= 0 && c[j] > h[lastH] && c[j - 1] <= h[lastH]) : !(c[j] < o[j] && o[j] - c[j] >= 0.6 * rng && lastL >= 0 && c[j] < l[lastL] && c[j - 1] >= l[lastL])) continue;
      let b = -1; for (let q = j - 1; q >= j - 5; q--) if (dir === 1 ? c[q] < o[q] : c[q] > o[q]) { b = q; break; } if (b < 0) continue;
      const zHi = h[b], zLo = l[b], near = dir === 1 ? zHi : zLo, far = dir === 1 ? zLo : zHi;
      let t = -1; for (let q = j + 1; q <= j + NLIM; q++) { if (dir === 1 ? c[q] < zLo : c[q] > zHi) break; if (dir === 1 ? (l[q] <= zHi && c[q] <= Infinity) : (h[q] >= zLo)) { t = q; break; } } if (t < 0) continue;
      const s = sOf(t), spct = Math.abs(c[t] - far) / c[t]; if (!(s > 0) || spct < 0.005 * s || spct > 0.25 * s) continue; if (dir === 1 ? !(c[t] > far) : !(c[t] < far)) continue;
      let lo10 = Infinity, hi10 = -Infinity; for (let q = b - 10; q < b; q++) { lo10 = Math.min(lo10, l[q]); hi10 = Math.max(hi10, h[q]); }
      const sweep = dir === 1 ? l[b] <= lo10 : h[b] >= hi10, fvg = dir === 1 ? l[j] > h[j - 2] : h[j] < l[j - 2], sm = S.sma(j, 50), trend = dir === 1 ? c[j] > sm : c[j] < sm;
      let rl = Infinity, rh = -Infinity; for (let q = j - 50; q < j; q++) { rl = Math.min(rl, l[q]); rh = Math.max(rh, h[q]); } const mid = (zHi + zLo) / 2, disc = dir === 1 ? mid <= (rl + rh) / 2 : mid >= (rl + rh) / 2;
      ev.push({ t, dir, spct, sweep, fvg, trend, disc }); } }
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
console.log(`Order blocks, ${label}: ${stocks.length} stocks, ${stocks.reduce((s, S) => s + S.ev.length, 0)} block returns.`);
const GRADES = [["all blocks (main)", e => true], ["sweep + fair value gap, grade A (main)", e => e.sweep && e.fvg], ["swept a nearby low/high", e => e.sweep], ["fair value gap in the leg", e => e.fvg], ["with the 50-bar trend", e => e.trend], ["discount/premium side of the range", e => e.disc], ["trend + discount/premium", e => e.trend && e.disc]];
const dayOf = k => k.slice(0, 10);
for (const dir of [1, -1]) for (const R of [1, 2]) { console.log(`\n=== ${dir === 1 ? "bullish blocks, long" : "bearish blocks, short"}, target ${R}R, stop beyond the far edge of the zone ===`);
  for (const [gname, pred] of GRADES) { const r = [], rnw = [], per = new Map(); let nEv = 0;
    stocks.forEach((S, si) => { for (const e of S.ev) { if (e.dir !== dir || !pred(e)) continue; nEv++; const v = bracket(S, e.t, dir, e.spct, R * e.spct, COST); if (!Number.isFinite(v)) continue; const pl = pool.get(S.d[e.t]); if (!pl) continue; const cs = [];
        for (let k = 0; k < 5; k++) { const [s2, t2] = pl[Math.floor(rnd() * pl.length)], u = bracket(stocks[s2], t2, dir, e.spct, R * e.spct, COST); if (Number.isFinite(u)) cs.push(u); } if (!cs.length) continue;
        r.push((v - 2 * COST) * 100); rnw.push(cs.filter(x => x - 2 * COST > 0).length / cs.length); const day = dayOf(S.d[e.t]); let p = per.get(day); if (!p) per.set(day, p = [0, 0]); p[0] += (v - mean(cs)) * 100; p[1]++; } });
    if (r.length < 30) { console.log(`${gname.padEnd(40)} only ${r.length} events`); continue; } const a = [], b = []; for (const [day, p] of per) (day >= SPLIT ? b : a).push(p[0] / p[1]); const all = a.concat(b);
    console.log(`${gname.padEnd(40)} n ${String(r.length).padStart(6)} win ${f2(r.filter(x => x > 0).length / r.length * 100, 1).padStart(5)}% avg ${f2(mean(r)).padStart(6)}% | random win ${f2(mean(rnw) * 100, 1).padStart(5)}% | edge ${f2(mean(all)).padStart(6)}% (t ${f2(tstat(all), 1).padStart(5)}, ${per.size} days) | first half ${f2(mean(a))}% (t ${f2(tstat(a), 1)}) | second ${f2(mean(b))}% (t ${f2(tstat(b), 1)})`); } }
