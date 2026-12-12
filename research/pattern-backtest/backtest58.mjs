// backtest58: fixed 1:3 risk-to-reward on the daily Supertrend flip (research, not shipped)
// Same trades as backtest57 (flip up + ADX gate, next-open entry, point-in-time S&P 500, 0.1% per side, price >= $50 and 20-day average volume >= 1M shares applied).
// Exits compared: the app's own (close under the Supertrend line), and a fixed stop of K ATR with the target at 1R, 2R or 3R (R = the stop distance), max hold 120 days.
// Question: does a 1:3 target beat taking profit earlier, and beat riding the trend?   node backtest58.mjs
import { data, memberAt, stats, f2, mean, WARM, exitSim } from "./lib41.mjs";
const stocks = [...data].filter(([s]) => s !== "SPY");
const trades = [];
for (const [sym, S] of stocks) { let busy = -1;
  for (let t = WARM; t < S.n - 2; t++) { if (t <= busy) continue;
    if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
    if (!(S.c[t] >= 50)) continue; if (!(S.vol20[t] >= 1e6)) continue;
    const base = exitSim(S, t, { st: true }); if (!base) continue; busy = t + base.days;
    trades.push({ sym, S, t, base }); } }
console.log(`${trades.length} flips (price >= $50, average volume >= 1M)`);
const rowOf = (name, rs) => { const s = stats(rs); const a = rs.filter(r => r.date < "2016-01-01"), b = rs.filter(r => r.date >= "2016-01-01");
  return `${name.padEnd(34)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% avg win ${f2(s.avgWin).padStart(5)}% avg loss ${f2(s.avgLoss).padStart(6)}% days ${f2(s.days, 0).padStart(3)} | 2006-15 ${f2(mean(a.map(r => r.ret))).padStart(6)}% | 2016-26 ${f2(mean(b.map(r => r.ret))).padStart(6)}%`; };
console.log(rowOf("app exit (close under Supertrend)", trades.map(x => x.base)));
for (const K of [1, 1.5, 2, 3]) for (const R of [1, 2, 3]) {
  const rs = []; for (const { S, t } of trades) { const stopPct = K * S.atr14[t] / S.c[t] * 100; const r = exitSim(S, t, { stop: stopPct, target: stopPct * R, maxHold: 120 }); if (r) rs.push(r); }
  console.log(rowOf(`stop ${K} ATR, target ${R}R (1:${R})`, rs)); }
console.log(`\n--- 1:3 with a Supertrend-line exit if the target is not reached (stop ${2} ATR, target 3R) ---`);
{ const rs = []; for (const { S, t } of trades) { const stopPct = 2 * S.atr14[t] / S.c[t] * 100; const r = exitSim(S, t, { st: true, stop: stopPct, target: stopPct * 3 }); if (r) rs.push(r); } console.log(rowOf("stop 2 ATR + target 3R + line exit", rs)); }
{ const rs = []; for (const { S, t } of trades) { const stopPct = 2 * S.atr14[t] / S.c[t] * 100; const r = exitSim(S, t, { st: true, stop: stopPct }); if (r) rs.push(r); } console.log(rowOf("stop 2 ATR + line exit (no target)", rs)); }
