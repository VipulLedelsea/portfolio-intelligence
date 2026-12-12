// backtest59: price-action structure (swing highs/lows, BOS, CHoCH, 20-day breakouts) as a confirmation on the daily Supertrend flip (research, not shipped as a score input).
// Same flips as backtest57/58 (flip up + ADX gate, next-open entry, point-in-time S&P 500, 0.1% per side, price >= $50, 20-day average volume >= 1M).
// The structure rules are the shipped ones: worker/structure.js is read and run as-is, so this tests the code the app uses.
// Question: do flips whose structure agrees (trend up, a fresh break or breakout) do better than all flips, on the app's exit and on a fixed stop / 3R target?   node backtest59.mjs
import { readFileSync } from "node:fs";
import { data, memberAt, stats, f2, mean, WARM, exitSim } from "./lib41.mjs";
const structureScan = new Function(`${readFileSync(new URL("../../worker/structure.js", import.meta.url), "utf8")};return structureScan;`)();
const K = Number(process.env.K || 5);
const stocks = [...data].filter(([s]) => s !== "SPY");
const trades = [];
for (const [sym, S] of stocks) { let busy = -1; let P = null;
  for (let t = WARM; t < S.n - 2; t++) { if (t <= busy) continue;
    if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
    if (!(S.c[t] >= 50)) continue; if (!(S.vol20[t] >= 1e6)) continue;
    const base = exitSim(S, t, { st: true }); if (!base) continue; busy = t + base.days;
    P = P || structureScan(S.h, S.l, S.c, S.v, K);
    // state at t, point in time
    const tr = P.trend[t]; let evAge = null, evKind = 0; for (let i = t; i > t - 10 && i >= 0; i--) if (P.event[i]) { evAge = t - i; evKind = P.event[i]; break; }
    let boAge = null, boVol = false; for (let i = t; i > t - 10 && i >= 0; i--) if (P.brk[i] === 1) { boAge = t - i; boVol = P.brkVol[i] === 1; break; }
    const sw = []; for (let k = P.swings.length - 1; k >= 0 && sw.length < 40; k--) if (P.swings[k].conf <= t) sw.push(P.swings[k]);
    const hs = sw.filter(x => x.kind === "H").slice(0, 2), ls = sw.filter(x => x.kind === "L").slice(0, 2);
    const hhhl = hs.length === 2 && ls.length === 2 && hs[0].price > hs[1].price && ls[0].price > ls[1].price;
    const swingLow = P.sl[t];
    trades.push({ sym, S, t, base, tr, evAge, evKind, boAge, boVol, hhhl, swingLow, date: S.d[t] }); } }
console.log(`${trades.length} flips (price >= $50, average volume >= 1M), swing K=${K}`);
const rowOf = (name, rs) => { const s = stats(rs); const a = rs.filter(r => r.date < "2016-01-01"), b = rs.filter(r => r.date >= "2016-01-01");
  return `${name.padEnd(46)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% avg win ${f2(s.avgWin).padStart(5)}% avg loss ${f2(s.avgLoss).padStart(6)}% days ${f2(s.days, 0).padStart(3)} | 2006-15 ${f2(mean(a.map(r => r.ret))).padStart(6)}% (${a.length}) | 2016-26 ${f2(mean(b.map(r => r.ret))).padStart(6)}% (${b.length})`; };
const fresh = x => (x.evAge !== null && x.evKind > 0) || x.boAge !== null;
const groups = [
  ["all flips", () => true],
  ["structure UP", x => x.tr === 1],
  ["structure DOWN or none", x => x.tr !== 1],
  ["structure UP + HH/HL sequence", x => x.tr === 1 && x.hhhl],
  ["structure UP + fresh BOS/CHoCH/breakout (10d)", x => x.tr === 1 && fresh(x)],
  ["structure UP, nothing fresh", x => x.tr === 1 && !fresh(x)],
  ["fresh CHoCH up (10d)", x => x.evAge !== null && x.evKind === 2],
  ["fresh BOS up (10d)", x => x.evAge !== null && x.evKind === 1],
  ["fresh 20d breakout (10d)", x => x.boAge !== null],
  ["fresh 20d breakout on volume", x => x.boAge !== null && x.boVol],
  ["UP + HH/HL + fresh", x => x.tr === 1 && x.hhhl && fresh(x)],
  ["CHoCH down in last 10d", x => x.evAge !== null && x.evKind < 0],
];
const exits = [
  ["APP EXIT (close under Supertrend line)", x => x.base],
  ["STOP 2 ATR + TARGET 3R", x => { const sp = 2 * x.S.atr14[x.t] / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * 3, maxHold: 120 }); }],
  ["STRUCTURE STOP (last swing low, 1-4 ATR) + 2R", x => { const atrp = x.S.atr14[x.t] / x.S.c[x.t] * 100; const raw = Number.isFinite(x.swingLow) ? (1 - x.swingLow / x.S.c[x.t]) * 100 : 2 * atrp; const sp = Math.min(4 * atrp, Math.max(atrp, raw)); return exitSim(x.S, x.t, { stop: sp, target: sp * 2, maxHold: 120 }); }],
];
for (const [en, fn] of exits) { console.log(`\n=== ${en} ===`);
  const cache = new Map(); const get = x => { if (!cache.has(x)) cache.set(x, fn(x)); return cache.get(x); };
  for (const [name, pred] of groups) { const rs = trades.filter(pred).map(get).filter(Boolean); if (rs.length) console.log(rowOf(name, rs)); } }
