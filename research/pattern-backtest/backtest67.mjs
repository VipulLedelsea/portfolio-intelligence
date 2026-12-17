// backtest67: how early do trend-start signals fire, and are the earlier ones worse? Research only, nothing shipped.
//   node --max-old-space-size=12000 backtest67.mjs 4H|1H     (3 years of hourly bars, current S&P 500, price >= $50, average volume >= 1M, as backtest65/66)
// Signals for "a trend starts up" (mirrored for down): Supertrend (10,3) flips (the app's), faster Supertrends (7,2) and (5,1.5), and LuxAlgo-logic internal / swing CHoCH (worker/luxsmc.js, committed, CC BY-NC-SA 4.0).
// Lag: the trend's origin is the lowest low in the 40 bars before the signal (highest high for a down trend); "run" = how far the close has already moved from it, in ATR(14) and as a share of the whole move
//   (origin to the highest high in the next 40 bars); "false start" = price takes out the origin within 20 bars. Quality: entry at the next open, stop 2 ATR(14) (the scan's), target 1R or 2R, 40-bar limit, against 5 random stocks
//   at the same bar with the same distances (mirrored for shorts), edge averaged per day, t over days, first/second half (as backtest66). Costs 0.02% a side.
import { readFileSync } from "node:fs";
const TF = process.argv[2] || "4H", HOLD = 40, COST = 0.0002, SPLIT = "2025-06-01";
const { luxStructureScan } = new Function(readFileSync(new URL("../../worker/luxsmc.js", import.meta.url), "utf8") + ";return { luxStructureScan };")();
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a", med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); }, tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = []; let key = null, cur = null; for (const r of rows) { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); key = k; } cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; } return out; }
function prep(rows) { const n = rows.length, S = { n, d: rows.map(r => r[0]), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c: rows.map(r => r[4]) };
  S.tr = S.h.map((x, i) => i ? Math.max(x - S.l[i], Math.abs(x - S.c[i - 1]), Math.abs(S.l[i] - S.c[i - 1])) : x - S.l[i]); S.atr14 = rma(S.tr, 14); return S; }
function rma(x, p) { const out = new Array(x.length).fill(NaN); let a = NaN; for (let i = 0; i < x.length; i++) { if (i === p - 1) { let s = 0; for (let j = 0; j < p; j++) s += x[j]; a = s / p; out[i] = a; } else if (i >= p) { a = (a * (p - 1) + x[i]) / p; out[i] = a; } } return out; }
function supertrend(S, p, m) { const { n, h, l, c, tr } = S, atr = rma(tr, p), dir = new Int8Array(n); let fu = NaN, fl = NaN, d = 1;
  for (let i = 0; i < n; i++) { if (!Number.isFinite(atr[i])) continue; const hl = (h[i] + l[i]) / 2, bu = hl + m * atr[i], bl = hl - m * atr[i];
    if (!Number.isFinite(fu)) { fu = bu; fl = bl; d = c[i] > hl ? 1 : -1; } else { const pu = fu, pl = fl; fu = (bu < pu || c[i - 1] > pu) ? bu : pu; fl = (bl > pl || c[i - 1] < pl) ? bl : pl; if (d === 1 && c[i] < fl) d = -1; else if (d === -1 && c[i] > fu) d = 1; }
    dir[i] = d; } return dir; }
function events(S) { const ev = [], { n, c, h, l, atr14 } = S;
  const add = (t, dir, kind) => { if (t < 80 || t >= n - HOLD - 3 || !(atr14[t] > 0)) return; ev.push({ t, dir, kind }); };
  for (const [p, m, name] of [[10, 3, "Supertrend (10,3) flip"], [7, 2, "Supertrend (7,2) flip"], [5, 1.5, "Supertrend (5,1.5) flip"]]) { const D = supertrend(S, p, m); for (let i = 60; i < n; i++) if (D[i] && D[i - 1] && D[i] !== D[i - 1]) add(i, D[i], name); }
  const X = luxStructureScan(h, l, c); for (const e of X.events) if (e.tag === "CHoCH") add(e.i, e.dir, `${e.scope} CHoCH`);
  for (const e of ev) { const { t, dir } = e; let o = dir === 1 ? Infinity : -Infinity, oi = t; for (let j = Math.max(0, t - 40); j <= t; j++) if (dir === 1 ? l[j] < o : h[j] > o) { o = dir === 1 ? l[j] : h[j]; oi = j; }
    let pk = dir === 1 ? -Infinity : Infinity; for (let j = t + 1; j <= Math.min(n - 1, t + 40); j++) pk = dir === 1 ? Math.max(pk, h[j]) : Math.min(pk, l[j]);
    const mv = dir * (c[t] - o), full = dir * (pk - o); e.runAtr = mv / atr14[t]; e.share = full > 0 ? Math.min(1.5, Math.max(0, mv / full)) : NaN; e.ago = t - oi;
    let fs = false; for (let j = t + 1; j <= Math.min(n - 1, t + 20); j++) if (dir === 1 ? l[j] < o : h[j] > o) { fs = true; break; } e.falseStart = fs; e.spct = 2 * atr14[t] / c[t]; }
  return ev; }
function bracket(S, t, dir, spct, tpct) { const e = t + 1; if (e + HOLD > S.n) return NaN; const en = S.o[e], stop = dir === 1 ? en * (1 - spct) : en * (1 + spct), tgt = dir === 1 ? en * (1 + tpct) : en * (1 - tpct), ret = x => dir * (x / en - 1);
  for (let k = e; k < e + HOLD; k++) { if (k > e && (dir === 1 ? S.o[k] <= stop : S.o[k] >= stop)) return ret(S.o[k]); if (dir === 1 ? S.l[k] <= stop : S.h[k] >= stop) return ret(stop); if (k > e && (dir === 1 ? S.o[k] >= tgt : S.o[k] <= tgt)) return ret(S.o[k]); if (dir === 1 ? S.h[k] >= tgt : S.l[k] <= tgt) return ret(tgt); }
  return ret(S.c[e + HOLD - 1]); }
const stocks = [], raw = JSON.parse(readFileSync("bars_1h.json", "utf8"));
for (const [sym, rows0] of Object.entries(raw)) { if (sym === "SPY" || rows0.length < 400) continue; if (rows0.some((r, i) => i && Math.abs(r[4] / rows0[i - 1][4] - 1) > 0.4)) continue;
  const vols = new Map(); for (const r of rows0) vols.set(r[0].slice(0, 10), (vols.get(r[0].slice(0, 10)) || 0) + r[5]); if (!(mean([...vols.values()]) >= 1e6)) continue;
  const S = prep(TF === "4H" ? aggregate(rows0, 240) : rows0); S.ev = events(S).filter(e => S.c[e.t] >= 50); stocks.push(S); }
const pool = new Map(); stocks.forEach((S, si) => { for (let t = 60; t < S.n - HOLD - 2; t++) if (S.c[t] >= 50) { const k = S.d[t]; (pool.get(k) || pool.set(k, []).get(k)).push([si, t]); } });
let seed = 67; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log(`Trend-start signals, ${TF}, 3 years of hourly bars, current S&P 500: ${stocks.length} stocks, ${stocks.reduce((s, S) => s + S.ev.length, 0)} signals. Bars are ${TF === "4H" ? "4-hour" : "1-hour"}.`);
const KINDS = ["Supertrend (10,3) flip", "Supertrend (7,2) flip", "Supertrend (5,1.5) flip", "internal CHoCH", "swing CHoCH"];
for (const dir of [1, -1]) { console.log(`\n##### ${dir === 1 ? "UP trend starts (long)" : "DOWN trend starts (short)"} #####`);
  console.log("LAG AND FALSE STARTS (all signals)\nsignal                       n    median bars origin->signal   median run (ATR)   median share of move used   false starts (origin lost in 20 bars)");
  for (const k of KINDS) { const a = stocks.flatMap(S => S.ev.filter(e => e.dir === dir && e.kind === k)); console.log(`${k.padEnd(26)} ${String(a.length).padStart(6)}   ${f2(med(a.map(e => e.ago)), 0).padStart(6)}   ${f2(med(a.map(e => e.runAtr)), 1).padStart(6)}   ${f2(med(a.map(e => e.share).filter(Number.isFinite)) * 100, 0).padStart(5)}%   ${f2(a.filter(e => e.falseStart).length / a.length * 100, 1).padStart(5)}%`); }
  for (const R of [1, 2]) { console.log(`\nQUALITY, stop 2 ATR, target ${R}R, vs 5 random stocks at the same bar`);
    for (const k of KINDS) { const r = [], rnw = [], per = new Map();
      stocks.forEach(S => { for (const e of S.ev) { if (e.dir !== dir || e.kind !== k) continue; const v = bracket(S, e.t, dir, e.spct, R * e.spct); if (!Number.isFinite(v)) continue; const pl = pool.get(S.d[e.t]); if (!pl) continue; const cs = [];
          for (let q = 0; q < 5; q++) { const [s2, t2] = pl[Math.floor(rnd() * pl.length)], u = bracket(stocks[s2], t2, dir, e.spct, R * e.spct); if (Number.isFinite(u)) cs.push(u); } if (!cs.length) continue;
          r.push((v - 2 * COST) * 100); rnw.push(cs.filter(x => x - 2 * COST > 0).length / cs.length); const day = S.d[e.t].slice(0, 10); let p = per.get(day); if (!p) per.set(day, p = [0, 0]); p[0] += (v - mean(cs)) * 100; p[1]++; } });
      if (r.length < 30) { console.log(`${k.padEnd(26)} only ${r.length}`); continue; } const a = [], b = []; for (const [day, p] of per) (day >= SPLIT ? b : a).push(p[0] / p[1]); const all = a.concat(b);
      console.log(`${k.padEnd(26)} n ${String(r.length).padStart(6)} win ${f2(r.filter(x => x > 0).length / r.length * 100, 1).padStart(5)}% avg ${f2(mean(r)).padStart(6)}% | random win ${f2(mean(rnw) * 100, 1).padStart(5)}% | edge ${f2(mean(all)).padStart(6)}% (t ${f2(tstat(all), 1).padStart(5)}, ${per.size} days) | first half ${f2(mean(a)).padStart(6)}% (t ${f2(tstat(a), 1)}) | second ${f2(mean(b)).padStart(6)}% (t ${f2(tstat(b), 1)})`); } } }
