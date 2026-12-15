// backtest64: every chart pattern in the book, tested on the time frame the book recommends for it (research only).
//   node --max-old-space-size=12000 backtest64.mjs 4H|1H     3 years of hourly bars (2023-12-13 to 2026-12-08, current S&P 500, price >= $50, average volume >= 1M); 4-hour bars are built from the hourly ones
//   node --max-old-space-size=12000 backtest64.mjs 30m|15m   73 days of 5-minute bars (2026-08-18 to 2026-12-08), 30- and 15-minute bars built from them (a thin sample)
// Detectors: patterns64.mjs, percentage thresholds scaled to the bar size (s = 14-bar ATR % of price / 2%); bar counts unchanged. Rules fixed in advance. Entry the next bar's open, the pattern's own stop and target, 40-bar limit,
// 0.02% a side, compared with 5 random stocks at the same bar with the same stop and target distances (mirrored for shorts), averaged per timestamp day; t over days. Each pattern is listed under the time frame the book gives it
// (book table in BOOK below); other patterns are skipped here. Daily patterns are covered by backtest43/63 (daily bars, 20 years).
import { readFileSync } from "node:fs";
import { addPivots, detectAll } from "./patterns64.mjs";
const TF = process.argv[2] || "4H", COST = 0.0002, HOLD = 40;
const CFG = { "4H": { file: "bars_1h.json", min: 240, split: "2025-06-01" }, "1H": { file: "bars_1h.json", min: 0, split: "2025-06-01" }, "30m": { file: "bars_5m.json", min: 30, split: "2026-10-15" }, "15m": { file: "bars_5m.json", min: 15, split: "2026-10-15" } }[TF];
const BOOK = { // book time frame for each pattern
  "4H": ["Bull flag", "Inverse head and shoulders", "Double bottom", "Rectangle, up with the trend", "Rectangle, down with the trend", "Channel breakout, up", "Channel breakout, down", "Cypher, bullish", "Cypher, bearish", "Butterfly, bullish", "Butterfly, bearish", "Expanding triangle, break up", "Expanding triangle, break down"],
  "1H": ["Bear flag", "Bull pennant", "Bear pennant", "Double top", "Rising wedge", "Descending triangle", "Ascending triangle", "Expanding triangle, break up", "Expanding triangle, break down", "Gartley, bullish", "Gartley, bearish", "Crab, bullish", "Crab, bearish", "Trendline bounce, rising", "Trendline bounce, falling"],
  "30m": ["Head and shoulders", "Falling wedge", "Cup and handle", "Bat, bullish", "Bat, bearish"],
  "15m": ["Triple top", "Triple bottom", "Rounding bottom", "Rounding top"] }[TF];
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a";
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); }, tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = []; let key = null, cur = null; for (const r of rows) { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); key = k; } cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; } return out; }
function prep(rows) { const n = rows.length, S = { n, d: rows.map(r => r[0]), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c: rows.map(r => r[4]) };
  const tr = S.h.map((x, i) => i ? Math.max(x - S.l[i], Math.abs(x - S.c[i - 1]), Math.abs(S.l[i] - S.c[i - 1])) : x - S.l[i]); S.atr14 = new Array(n).fill(NaN); let sum = 0; for (let i = 0; i < n; i++) { sum += tr[i]; if (i >= 14) sum -= tr[i - 14]; if (i >= 13) S.atr14[i] = sum / 14; } return addPivots(S); }
function bracket(S, t, dir, spct, tpct) { const e = t + 1; if (e + HOLD > S.n) return NaN; const en = S.o[e], stop = dir === 1 ? en * (1 - spct) : en * (1 + spct), tgt = dir === 1 ? en * (1 + tpct) : en * (1 - tpct), ret = x => dir * (x / en - 1);
  for (let k = e; k < e + HOLD; k++) { if (k > e && (dir === 1 ? S.o[k] <= stop : S.o[k] >= stop)) return ret(S.o[k]); if (dir === 1 ? S.l[k] <= stop : S.h[k] >= stop) return ret(stop); if (k > e && (dir === 1 ? S.o[k] >= tgt : S.o[k] <= tgt)) return ret(S.o[k]); if (dir === 1 ? S.h[k] >= tgt : S.l[k] <= tgt) return ret(tgt); }
  return ret(S.c[e + HOLD - 1]); }
const raw = JSON.parse(readFileSync(CFG.file, "utf8")), stocks = [], events = new Map(); let first = "9", last = "";
for (const [sym, rows0] of Object.entries(raw)) { if (sym === "SPY" || rows0.length < 400) continue; if (rows0.some((r, i) => i && Math.abs(r[4] / rows0[i - 1][4] - 1) > 0.4)) continue;
  const vols = new Map(); for (const r of rows0) vols.set(r[0].slice(0, 10), (vols.get(r[0].slice(0, 10)) || 0) + r[5]); if (!(mean([...vols.values()]) >= 1e6)) continue;
  const rows = CFG.min ? aggregate(rows0, CFG.min) : rows0, S = prep(rows), si = stocks.push(S) - 1, lastAt = new Map(); if (rows[0][0] < first) first = rows[0][0]; if (rows.at(-1)[0] > last) last = rows.at(-1)[0];
  for (let t = 160; t < S.n - HOLD - 2; t++) { if (!(S.c[t] >= 50)) continue; const s = Math.min(1.5, Math.max(0.1, S.atr14[t] / S.c[t] / 0.02)); if (!Number.isFinite(s)) continue;
    for (const e of detectAll(S, t, s)) { if (!BOOK.includes(e.name)) continue; if (t - (lastAt.get(e.name) ?? -99) < 12) continue; lastAt.set(e.name, t);
      (events.get(e.name) || events.set(e.name, []).get(e.name)).push({ si, t, key: S.d[t], dir: e.dir, spct: Math.abs(e.stop / S.c[t] - 1), tpct: Math.abs(e.target / S.c[t] - 1) }); } } }
const pool = new Map(); stocks.forEach((S, si) => { for (let t = 160; t < S.n - HOLD - 2; t++) if (S.c[t] >= 50) (pool.get(S.d[t]) || pool.set(S.d[t], []).get(S.d[t])).push([si, t]); });
let seed = 64; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log(`${TF} bars, ${stocks.length} stocks, ${first.slice(0, 10)} to ${last.slice(0, 10)}; patterns the book assigns to ${TF}: ${BOOK.join("; ")}\n`);
const rows = [];
for (const name of BOOK) { const list = events.get(name) || []; if (list.length < 30) { rows.push({ name, n: list.length }); continue; } const r = [], rw = [], rnw = [], per = new Map();
  for (const ev of list) { const S = stocks[ev.si], v = bracket(S, ev.t, ev.dir, ev.spct, ev.tpct); if (!Number.isFinite(v)) continue; const pl = pool.get(ev.key), cs = [];
    for (let k = 0; k < 5; k++) { const [s2, t2] = pl[Math.floor(rnd() * pl.length)], u = bracket(stocks[s2], t2, ev.dir, ev.spct, ev.tpct); if (Number.isFinite(u)) cs.push(u); } if (!cs.length) continue;
    r.push((v - 2 * COST) * 100); rw.push(ev.tpct / ev.spct); rnw.push(cs.filter(x => x - 2 * COST > 0).length / cs.length); const day = ev.key.slice(0, 10); let p = per.get(day); if (!p) per.set(day, p = [0, 0]); p[0] += (v - mean(cs)) * 100; p[1]++; }
  const a = [], b = []; for (const [day, p] of per) (day >= CFG.split ? b : a).push(p[0] / p[1]); const all = a.concat(b);
  rows.push({ name, n: r.length, win: r.filter(x => x > 0).length / r.length * 100, avg: mean(r), rr: mean(rw), rwin: mean(rnw) * 100, ex: mean(all), t: tstat(all), exA: mean(a), tA: tstat(a), exB: mean(b), tB: tstat(b), days: per.size }); }
for (const r of rows) console.log(r.win === undefined ? `${r.name.padEnd(34)} only ${r.n} events, skipped` : `${r.name.padEnd(34)} n ${String(r.n).padStart(5)} win ${f2(r.win, 1).padStart(5)}% avg ${f2(r.avg).padStart(6)}% R:R ${f2(r.rr, 1)} | random win ${f2(r.rwin, 1).padStart(5)}% | edge ${f2(r.ex).padStart(6)}% (t ${f2(r.t, 1).padStart(5)}, ${r.days} days) | first half ${f2(r.exA)}% (t ${f2(r.tA, 1)}) | second ${f2(r.exB)}% (t ${f2(r.tB, 1)})`);
