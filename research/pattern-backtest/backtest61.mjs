// backtest61: does a 5-minute entry refinement improve the 4-hour idea / 1-hour setup (research only; 73 days of 5-minute bars, 2026-08-18 to 2026-12-08, current S&P 500, long side).
// Idea: the 4-hour Supertrend(10,3) turns up (4-hour bars 09:30-13:30 and 13:30-16:00, built from 5-minute bars). Setup level: the 1-hour 20-EMA when that 4-hour bar closed. Risk unit R = 2 x ATR(14) of 1-HOUR bars,
// the same for every variant, so the stop and targets stay hour-sized and costs stay small against R. Exits are checked on 5-minute bars: hard stop -1R (stop first when a bar touches both), all out at 1R / 2R / 3R, close of day 5 otherwise.
// Entries, all valid for the 96 five-minute bars (8 hours of trading) after the 4-hour bar closes:
//   next     market at the next 5-minute open (no setup level; control)
//   limit    buy limit at the 1-hour 20-EMA, filled when a 5-minute low trades 0.03% through it or a bar opens under it (the shipped 4H/1H rule)
//   reclaim  after the limit level is touched, wait for a green 5-minute bar closing above the 5-minute 20-EMA (within 12 bars), buy the next open; skipped if price fell a full R first
//   st5      after the limit level is touched, wait for the 5-minute Supertrend(10,3) to turn up (within 12 bars), buy the next open; same skip
// Paired comparison: the same idea events, refined entry minus plain limit on events where both fill, t from per-day averages (events cluster in time). Costs 0.02% and 0.05% per side. Price >= $50 and average daily volume >= 1M, as in the scanner.
//   node --max-old-space-size=12000 backtest61.mjs
import { readFileSync } from "node:fs";
const TT = 0.0003, W = 96, H = 390, CONF = 12, COSTS = [0.0002, 0.0005];
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a";
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = [], last = []; let key = null, cur = null;
  rows.forEach((r, i) => { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); last.push(i); key = k; }
    cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; last[last.length - 1] = i; });
  return { out, last }; }
function prep(rows) { const n = rows.length, o = [], h = [], l = [], c = [];
  for (const r of rows) { o.push(r[1]); h.push(r[2]); l.push(r[3]); c.push(r[4]); }
  const tr = h.map((x, i) => i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]);
  const atr14 = new Array(n).fill(NaN); { let s = 0; for (let i = 0; i < n; i++) { s += tr[i]; if (i >= 14) s -= tr[i - 14]; if (i >= 13) atr14[i] = s / 14; } }
  const ema20 = new Array(n).fill(NaN); { const k = 2 / 21; ema20[0] = c[0]; for (let i = 1; i < n; i++) ema20[i] = c[i] * k + ema20[i - 1] * (1 - k); }
  const st = new Array(n).fill(0); { let prev = NaN, fu = NaN, fl = NaN; for (let i = 0; i < n; i++) { prev = i < 10 ? NaN : i === 10 ? tr.slice(1, 11).reduce((s, x) => s + x, 0) / 10 : (prev * 9 + tr[i]) / 10;
      if (i < 10) continue; const mid = (h[i] + l[i]) / 2, bu = mid + 3 * prev, bl = mid - 3 * prev;
      if (i === 10) { fu = bu; fl = bl; st[i] = c[i] >= mid ? 1 : -1; } else { fu = (bu < fu || c[i - 1] > fu) ? bu : fu; fl = (bl > fl || c[i - 1] < fl) ? bl : fl; st[i] = st[i - 1] === -1 ? (c[i] > fu ? 1 : -1) : (c[i] < fl ? -1 : 1); } } }
  return { n, o, h, l, c, atr14, ema20, st }; }

const raw = JSON.parse(readFileSync("bars_5m.json", "utf8"));
const ENTRIES = {
  next: (S, e0) => ({ f: e0, en: S.o[e0] }),
  limit: (S, e0, L) => { for (let k = e0; k < Math.min(S.n, e0 + W); k++) { if (S.o[k] <= L) return { f: k, en: S.o[k], touch: k }; if (S.l[k] <= L * (1 - TT)) return { f: k, en: L, intra: true, touch: k }; } return null; },
  reclaim: (S, e0, L, R) => { let t0 = -1; for (let k = e0; k < Math.min(S.n, e0 + W); k++) if (S.o[k] <= L || S.l[k] <= L * (1 - TT)) { t0 = k; break; } if (t0 < 0) return null;
    for (let k = t0; k < Math.min(S.n - 1, t0 + CONF); k++) { if (S.l[k] <= L - R) return null; if (k > t0 - 1 && S.c[k] > S.ema20[k] && S.c[k] > S.o[k]) return { f: k + 1, en: S.o[k + 1] }; } return null; },
  st5: (S, e0, L, R) => { let t0 = -1; for (let k = e0; k < Math.min(S.n, e0 + W); k++) if (S.o[k] <= L || S.l[k] <= L * (1 - TT)) { t0 = k; break; } if (t0 < 0) return null;
    for (let k = t0; k < Math.min(S.n - 1, t0 + CONF); k++) { if (S.l[k] <= L - R) return null; if (S.st[k] === 1 && S.st[k - 1] === -1) return { f: k + 1, en: S.o[k + 1] }; } return null; },
};
const EXITS = { "1R": 1, "2R": 2, "3R": 3 };
function sim(S, f, en, intra, R, tm) { if (!(en > 0) || f + H - 1 >= S.n) return null; const stop = en - R, tgt = en + tm * R, last = f + H - 1;
  for (let k = f; k <= last; k++) { if (k > f && S.o[k] <= stop) return S.o[k] / en - 1; if (S.l[k] <= stop) return stop / en - 1; if (!(intra && k === f)) { if (k > f && S.o[k] >= tgt) return S.o[k] / en - 1; if (S.h[k] >= tgt) return tgt / en - 1; } }
  return S.c[last] / en - 1; }

const events = []; let nStocks = 0;
for (const [sym, rows] of Object.entries(raw)) { if (sym === "SPY" || rows.length < 5000) continue;
  if (rows.some((r, i) => i && Math.abs(r[4] / rows[i - 1][4] - 1) > 0.4)) continue;
  const vols = new Map(); for (const r of rows) vols.set(r[0].slice(0, 10), (vols.get(r[0].slice(0, 10)) || 0) + r[5]);
  if (!(mean([...vols.values()]) >= 1e6) || !(rows.at(-1)[4] >= 50)) continue;
  nStocks++;
  const S = prep(rows), h1 = aggregate(rows, 60), h4 = aggregate(rows, 240), H1 = prep(h1.out), I = prep(h4.out);
  const hourOf = new Int32Array(S.n).fill(-1); h1.last.forEach((li, j) => { hourOf[li] = j; });
  for (let j = 11; j < I.n - 1; j++) { if (!(I.st[j] === 1 && I.st[j - 1] === -1)) continue;
    const li = h4.last[j], e0 = li + 1; if (e0 >= S.n - 1) continue; const hj = hourOf[li]; if (hj < 0) continue;
    const L = H1.ema20[hj], R = 2 * H1.atr14[hj]; if (!(L > 0) || !(R > 0) || R / L > 0.2) continue;
    events.push({ S, e0, L, R, day: rows[e0][0].slice(0, 10), sym }); } }
console.log(`${nStocks} stocks, ${events.length} 4-hour flips up (price >= $50, average volume >= 1M), 5-minute bars ${Object.values(raw)[0][0][0]} to ${Object.values(raw)[0].at(-1)[0]}`);

const res = {}; // variant|exit -> [{ret, day, i}]
events.forEach((ev, i) => { for (const [vn, fn] of Object.entries(ENTRIES)) { const fill = fn(ev.S, ev.e0, ev.L, ev.R); if (!fill) continue;
  for (const [xn, tm] of Object.entries(EXITS)) { const ret = sim(ev.S, fill.f, fill.en, fill.intra, ev.R, tm); if (ret === null) continue; (res[`${vn}|${xn}`] ||= []).push({ ret, day: ev.day, i, risk: ev.R / fill.en }); } } });
const perDay = rows => { const m = new Map(); for (const r of rows) (m.get(r.day) || m.set(r.day, []).get(r.day)).push(r.d); return [...m.values()].map(mean); };
console.log("\nvariant|exit       fills  win%   avg gross | net 0.02%/side  net 0.05%/side | stop% | vs plain limit, same events: diff (t, days, n paired)");
for (const xn of Object.keys(EXITS)) for (const vn of Object.keys(ENTRIES)) { const rows = res[`${vn}|${xn}`] || []; if (!rows.length) continue;
  const gross = mean(rows.map(r => r.ret)) * 100, win = rows.filter(r => r.ret > 0).length / rows.length * 100, stop = mean(rows.map(r => r.risk)) * 100;
  let cmp = "";
  if (vn !== "limit") { const base = new Map((res[`limit|${xn}`] || []).map(r => [r.i, r])); const pairs = rows.filter(r => base.has(r.i)).map(r => ({ day: r.day, d: (r.ret - base.get(r.i).ret) * 100 }));
    cmp = pairs.length > 5 ? `${f2(mean(pairs.map(p => p.d)), 3)}% (t ${f2(tstat(perDay(pairs)), 1)}, ${perDay(pairs).length}d, ${pairs.length})` : "n/a"; }
  console.log(`${(vn + "|" + xn).padEnd(16)} ${String(rows.length).padStart(6)} ${f2(win, 1).padStart(5)} ${f2(gross, 3).padStart(8)}% | ${f2(gross - 2 * COSTS[0] * 100, 3).padStart(8)}%  ${f2(gross - 2 * COSTS[1] * 100, 3).padStart(8)}% | ${f2(stop, 2)} | ${cmp}`); }
// Entry price quality: how far the refined entry is from the plain limit price, as a share of R, on events where both fill
const lim = new Map((res["limit|1R"] || []).map(r => [r.i, r]));
console.log("\nfills as a share of the 4-hour flips: " + Object.keys(ENTRIES).map(v => `${v} ${f2((res[`${v}|1R`] || []).length / events.length * 100, 1)}%`).join(", "));
