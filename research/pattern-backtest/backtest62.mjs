// backtest62: does a trend-strength (ADX) regime gate improve the intraday scans? (research only; motivated by LuxAlgo screenshots where signals worked in "Trending" and whipsawed in "Ranging")
//   node --max-old-space-size=12000 backtest62.mjs A    4-hour idea, 1-hour entry   (hourly bars 2023-12-13 to 2026-12-08, the shipped scan)
//   node --max-old-space-size=12000 backtest62.mjs C    1-hour idea, 30-minute entry (same 5-minute data; 20 entry bars = 4 days horizon is 52 bars)
//   node --max-old-space-size=12000 backtest62.mjs B    1-hour idea, 15-minute entry (5-minute bars 2026-08-18 to 2026-12-08, 73 days, the new Intraday trading scan)
// Idea: Supertrend(10,3) turns up on the idea timeframe. Entry: buy limit at the entry-timeframe 20-EMA as it stood when the idea bar closed, valid for 8 entry bars, filled when a low trades 0.03% through it or a bar opens under it.
// R = 2 x ATR(14) of entry bars; stop -1R, all out at 1R / 2R / 3R, otherwise the close of the last bar (20 days for A, 4 days for B). Long only, current S&P 500, price >= $50, average volume >= 1M, flips at least 12 entry bars apart per stock.
// Regime gates, all read at the idea bar's close (point in time): ADX(14) of the IDEA timeframe >= 20 (and rising versus 5 idea bars earlier), >= 25, ADX of the ENTRY timeframe >= 20, and (mode A, to Nov 5 2026) the daily
// gates the app already uses: daily Supertrend up, and daily ADX >= 20 and rising. Each group is compared with the rest of the fills, paired by day (t over days). Seven gates are tried, so only |t| of about 2.5 or more deserves a second look.
import { readFileSync } from "node:fs";
import { data as DAILY } from "./lib41.mjs";
const MODE = process.argv[2] || "A";
const CFG = MODE === "C" ? { file: "bars_5m.json", base: 30, idea: 60, H: 52, name: "1-hour idea, 30-minute entry" } : MODE === "A" ? { file: "bars_1h.json", base: null, idea: 240, H: 140, name: "4-hour idea, 1-hour entry" } : { file: "bars_5m.json", base: 15, idea: 60, H: 104, name: "1-hour idea, 15-minute entry" };
const W = 8, TT = 0.0003, COST = 0.0002, GAP = 12;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a";
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = [], last = []; let key = null, cur = null;
  rows.forEach((r, i) => { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); last.push(i); key = k; }
    cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; last[last.length - 1] = i; });
  return { out, last }; }
function adxOf(h, l, c, p = 14) { const n = c.length, adx = new Array(n).fill(NaN); let tr14 = 0, p14 = 0, m14 = 0; const dx = [];
  for (let i = 1; i < n; i++) { const up = h[i] - h[i - 1], dn = l[i - 1] - l[i], pdm = up > dn && up > 0 ? up : 0, mdm = dn > up && dn > 0 ? dn : 0, tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    if (i <= p) { tr14 += tr; p14 += pdm; m14 += mdm; } else { tr14 = tr14 - tr14 / p + tr; p14 = p14 - p14 / p + pdm; m14 = m14 - m14 / p + mdm; }
    if (i >= p) { const pdi = 100 * p14 / tr14, mdi = 100 * m14 / tr14; dx.push(100 * Math.abs(pdi - mdi) / (pdi + mdi || 1)); const k = dx.length; adx[i] = k === p ? mean(dx) : k > p ? (adx[i - 1] * (p - 1) + dx[k - 1]) / p : NaN; } }
  return adx; }
function prep(rows) { const n = rows.length, o = [], h = [], l = [], c = [];
  for (const r of rows) { o.push(r[1]); h.push(r[2]); l.push(r[3]); c.push(r[4]); }
  const tr = h.map((x, i) => i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]);
  const atr14 = new Array(n).fill(NaN); { let s = 0; for (let i = 0; i < n; i++) { s += tr[i]; if (i >= 14) s -= tr[i - 14]; if (i >= 13) atr14[i] = s / 14; } }
  const ema20 = new Array(n).fill(NaN); { const k = 2 / 21; ema20[0] = c[0]; for (let i = 1; i < n; i++) ema20[i] = c[i] * k + ema20[i - 1] * (1 - k); }
  const st = new Array(n).fill(0); { let prev = NaN, fu = NaN, fl = NaN; for (let i = 0; i < n; i++) { prev = i < 10 ? NaN : i === 10 ? tr.slice(1, 11).reduce((s, x) => s + x, 0) / 10 : (prev * 9 + tr[i]) / 10;
      if (i < 10) continue; const mid = (h[i] + l[i]) / 2, bu = mid + 3 * prev, bl = mid - 3 * prev;
      if (i === 10) { fu = bu; fl = bl; st[i] = c[i] >= mid ? 1 : -1; } else { fu = (bu < fu || c[i - 1] > fu) ? bu : fu; fl = (bl > fl || c[i - 1] < fl) ? bl : fl; st[i] = st[i - 1] === -1 ? (c[i] > fu ? 1 : -1) : (c[i] < fl ? -1 : 1); } } }
  return { n, o, h, l, c, atr14, ema20, st, adx: adxOf(h, l, c) }; }
function sim(S, f, en, intra, R, tm) { if (f + CFG.H - 1 >= S.n) return null; const stop = en - R, tgt = en + tm * R, last = f + CFG.H - 1;
  for (let k = f; k <= last; k++) { if (k > f && S.o[k] <= stop) return S.o[k] / en - 1; if (S.l[k] <= stop) return stop / en - 1; if (!(intra && k === f)) { if (k > f && S.o[k] >= tgt) return S.o[k] / en - 1; if (S.h[k] >= tgt) return tgt / en - 1; } }
  return S.c[last] / en - 1; }
const dayIndex = (S, day) => { let lo = 0, hi = S.d.length - 1, ans = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (S.d[mid] < day) { ans = mid; lo = mid + 1; } else hi = mid - 1; } return ans; };

const raw = JSON.parse(readFileSync(CFG.file, "utf8")), events = []; let nStocks = 0, first = "", lastDay = "";
for (const [sym, rows0] of Object.entries(raw)) { if (sym === "SPY") continue; const rows = CFG.base ? aggregate(rows0, CFG.base).out : rows0; if (rows.length < 400) continue;
  if (rows.some((r, i) => i && Math.abs(r[4] / rows[i - 1][4] - 1) > 0.4)) continue;
  const vols = new Map(); for (const r of rows0) vols.set(r[0].slice(0, 10), (vols.get(r[0].slice(0, 10)) || 0) + r[5]); if (!(mean([...vols.values()]) >= 1e6)) continue;
  nStocks++; if (!first || rows[0][0].slice(0, 10) < first) first = rows[0][0].slice(0, 10); if (rows.at(-1)[0].slice(0, 10) > lastDay) lastDay = rows.at(-1)[0].slice(0, 10);
  const S = prep(rows), ag = aggregate(rows, CFG.idea), I = prep(ag.out), D = DAILY.get(sym); let lastE = -99;
  for (let j = 14; j < I.n; j++) { if (!(I.st[j] === 1 && I.st[j - 1] === -1)) continue;
    const e0 = ag.last[j] + 1; if (e0 < 30 || e0 >= S.n - CFG.H - 2 || e0 - lastE < GAP || !(S.c[e0 - 1] >= 50)) continue; lastE = e0;
    const L = S.ema20[e0 - 1]; if (!(L > 0)) continue; let f = -1, en = L, intra = false;
    for (let k = e0; k < Math.min(S.n, e0 + W); k++) { if (S.o[k] <= L) { f = k; en = S.o[k]; break; } if (S.l[k] <= L * (1 - TT)) { f = k; en = L; intra = true; break; } }
    if (f < 0) continue; const atr = S.atr14[f - 1]; if (!(atr > 0)) continue; const R = 2 * atr; if (R / en > 0.2) continue;
    const ret = [1, 2, 3].map(tm => sim(S, f, en, intra, R, tm)); if (ret.some(x => x === null)) continue;
    const day = rows[e0][0].slice(0, 10); let dAl = null, dGate = null;
    if (D && MODE === "A") { const t = dayIndex(D, day); if (t > 10 && t >= D.n - 1 ? false : t > 10 && D.d[D.n - 1] > day) { dAl = D.st[t] === 1; dGate = D.st[t] === 1 && D.adx[t] >= 20 && D.adx[t] > D.adx[t - 5]; } }
    events.push({ day, ret, ia: I.adx[j], iaRise: I.adx[j] > I.adx[j - 5], ea: S.adx[e0 - 1], dAl, dGate, risk: R / en }); } }
console.log(`${CFG.name}: ${nStocks} stocks, ${events.length} fills (price >= $50, average volume >= 1M), ${first} to ${lastDay}. Stop width average ${f2(mean(events.map(e => e.risk)) * 100)}%`);

const groups = [
  ["all fills", () => true],
  ["idea ADX >= 20", e => e.ia >= 20], ["idea ADX < 20", e => e.ia < 20], ["idea ADX >= 25", e => e.ia >= 25],
  ["idea ADX >= 20 and rising", e => e.ia >= 20 && e.iaRise], ["idea ADX < 20 or falling", e => !(e.ia >= 20 && e.iaRise)],
  ["entry-timeframe ADX >= 20", e => e.ea >= 20],
  ...(MODE === "A" ? [["daily Supertrend up", e => e.dAl === true], ["daily Supertrend not up", e => e.dAl === false], ["daily gate (up, ADX >= 20 and rising)", e => e.dGate === true], ["idea ADX >= 20 rising + daily gate", e => e.dGate === true && e.ia >= 20 && e.iaRise]] : []),
];
const cut = MODE === "A" ? ["2024-01-01", "2025-01-01", "2026-01-01"] : ["2026-10-01"];
const label = MODE === "A" ? ["2023", "2024", "2025", "2026"] : ["Aug-Sep", "Oct-Dec"];
const per = rows => { const o = label.map(() => []); for (const r of rows) { let k = 0; while (k < cut.length && r.day >= cut[k]) k++; o[k].push(r.v); } return o.map(a => a.length ? `${f2(mean(a) * 100)}%(${a.length})` : "-").join(" "); };
for (const [xi, xn] of ["1R", "2R", "3R"].entries()) { console.log(`\n=== exit all out at ${xn} (gross; net at 0.02% a side is 0.04% lower) ===`);
  console.log("group".padEnd(42) + "fills win%   avg gross  net   | by period " + label.join(" / ") + "  | vs the rest: diff (t over days, days)");
  for (const [name, pred] of groups) { const g = events.filter(pred); if (g.length < 15) { console.log(name.padEnd(42) + `${g.length} (too few)`); continue; }
    const rows = g.map(e => ({ v: e.ret[xi], day: e.day })), win = g.filter(e => e.ret[xi] > 0).length / g.length * 100, avg = mean(g.map(e => e.ret[xi])) * 100;
    let cmp = ""; const rest = events.filter(e => !pred(e) && (name.includes("daily") ? e.dAl !== null : true));
    if (name !== "all fills" && rest.length > 15) { const bd = new Map(); for (const e of g) (bd.get(e.day) || bd.set(e.day, [[], []]).get(e.day))[0].push(e.ret[xi]); for (const e of rest) (bd.get(e.day) || bd.set(e.day, [[], []]).get(e.day))[1].push(e.ret[xi]);
      const diffs = [...bd.values()].filter(v => v[0].length && v[1].length).map(v => (mean(v[0]) - mean(v[1])) * 100); cmp = diffs.length > 5 ? `${f2(mean(diffs), 3)}% (t ${f2(tstat(diffs), 1)}, ${diffs.length}d)` : "n/a"; }
    console.log(`${name.padEnd(42)}${String(g.length).padStart(5)} ${f2(win, 1).padStart(5)} ${f2(avg, 3).padStart(8)}% ${f2(avg - 4 * COST * 100 / 2, 3).padStart(7)}% | ${per(rows)} | ${cmp}`); } }
