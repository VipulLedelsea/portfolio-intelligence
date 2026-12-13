// backtest60: volume profile and the point of control (POC) as a filter / stop on the daily Supertrend flip (research, not shipped).
// Same flips as backtest57-59 (flip up + ADX gate, next-open entry, point-in-time S&P 500, 0.1% per side, price >= $50, 20-day average volume >= 1M).
// The profile is an approximation from DAILY bars (no intraday history exists for 20 years): each day's volume is spread evenly over the bins its high-low range covers,
// over the last W days up to and including the signal day (point in time). Bins are 0.25 daily ATR wide. POC = fullest bin; value area = 70% of volume around it.
// Questions: does the position against the POC / value area, or the volume overhead, sort flips? Does a stop just under the POC beat an equal-width ATR stop?   W=60 node backtest60.mjs
import { data, memberAt, stats, f2, WARM, exitSim } from "./lib41.mjs";
const stocks = [...data].filter(([s]) => s !== "SPY");

function profile(S, t, W) {
  const a = Math.max(0, t - W + 1); let lo = Infinity, hi = -Infinity;
  for (let j = a; j <= t; j++) { if (S.l[j] < lo) lo = S.l[j]; if (S.h[j] > hi) hi = S.h[j]; }
  const atr = S.atr14[t], w = 0.25 * atr; if (!(atr > 0) || !(hi > lo)) return null;
  const nb = Math.min(600, Math.max(10, Math.ceil((hi - lo) / w))), bw = (hi - lo) / nb, vol = new Float64Array(nb);
  for (let j = a; j <= t; j++) { if (!(S.v[j] > 0)) continue; const b0 = Math.min(nb - 1, Math.floor((S.l[j] - lo) / bw)), b1 = Math.min(nb - 1, Math.floor((S.h[j] - lo) / bw)), k = b1 - b0 + 1; for (let b = b0; b <= b1; b++) vol[b] += S.v[j] / k; }
  let total = 0, poc = 0; for (let b = 0; b < nb; b++) { total += vol[b]; if (vol[b] > vol[poc]) poc = b; }
  let vlo = poc, vhi = poc, acc = vol[poc];
  while (acc < 0.7 * total && (vlo > 0 || vhi < nb - 1)) { const dn = vlo > 0 ? vol[vlo - 1] : -1, up = vhi < nb - 1 ? vol[vhi + 1] : -1; if (up >= dn) { vhi++; acc += vol[vhi]; } else { vlo--; acc += vol[vlo]; } }
  const px = b => lo + (b + 0.5) * bw, mean = total / nb;
  const c = S.c[t], cb = Math.min(nb - 1, Math.max(0, Math.floor((c - lo) / bw))), top = Math.min(nb - 1, Math.floor((c + 3 * atr - lo) / bw));
  let over = 0, k = 0; for (let b = cb + 1; b <= top; b++) { over += vol[b]; k++; }
  return { poc: px(poc), val: lo + vlo * bw, vah: lo + (vhi + 1) * bw, atr, c, overhead: k ? over / k / mean : 0, overBins: k };
}

const rowOf = (name, rs) => { const s = stats(rs), a = rs.filter(r => r.date < "2016-01-01"), b = rs.filter(r => r.date >= "2016-01-01"), m = x => x.length ? f2(x.reduce((p, r) => p + r.ret, 0) / x.length) : "n/a";
  return `${name.padEnd(46)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% avg win ${f2(s.avgWin).padStart(5)}% avg loss ${f2(s.avgLoss).padStart(6)}% days ${f2(s.days, 0).padStart(3)} | 2006-15 ${m(a).padStart(6)}% (${a.length}) | 2016-26 ${m(b).padStart(6)}% (${b.length})`; };

for (const W of (process.env.W || "60,120").split(",").map(Number)) {
  const trades = [];
  for (const [sym, S] of stocks) { let busy = -1;
    for (let t = WARM; t < S.n - 2; t++) { if (t <= busy) continue;
      if (!(S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5])) continue;
      if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130)) continue;
      if (!(S.c[t] >= 50) || !(S.vol20[t] >= 1e6)) continue;
      const base = exitSim(S, t, { st: true }); if (!base) continue; busy = t + base.days;
      const P = profile(S, t, W); if (!P) continue;
      trades.push({ S, t, base, P, d: (S.c[t] - P.poc) / P.atr, date: S.d[t] }); } }
  console.log(`\n################ window ${W} days: ${trades.length} flips ################`);
  const inVA = x => x.P.c >= x.P.val && x.P.c <= x.P.vah;
  const groups = [
    ["all flips", () => true],
    ["close above POC", x => x.d > 0], ["close below POC", x => x.d <= 0],
    ["above POC by 0-1 ATR", x => x.d > 0 && x.d <= 1], ["above POC by 1-3 ATR", x => x.d > 1 && x.d <= 3], ["above POC by more than 3 ATR", x => x.d > 3],
    ["below POC by 0-1 ATR", x => x.d <= 0 && x.d > -1], ["below POC by 1-3 ATR", x => x.d <= -1 && x.d > -3], ["below POC by more than 3 ATR", x => x.d <= -3],
    ["inside value area", inVA], ["above value area high", x => x.P.c > x.P.vah], ["below value area low", x => x.P.c < x.P.val],
    ["clear air above (volume overhead <= 0.5x avg)", x => x.P.overhead <= 0.5], ["middle overhead volume", x => x.P.overhead > 0.5 && x.P.overhead < 1.5], ["heavy overhead volume (>= 1.5x avg)", x => x.P.overhead >= 1.5],
    ["POC overhead within 3 ATR (resistance)", x => x.d < 0 && x.d >= -3],
  ];
  const exits = [["APP EXIT (close under Supertrend line)", x => x.base], ["STOP 2 ATR + TARGET 3R", x => { const sp = 2 * x.P.atr / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * 3, maxHold: 120 }); }]];
  for (const [en, fn] of exits) { console.log(`\n=== ${en} ===`); const cache = new Map(), get = x => { if (!cache.has(x)) cache.set(x, fn(x)); return cache.get(x); };
    for (const [name, pred] of groups) { const rs = trades.filter(pred).map(get).filter(Boolean); if (rs.length >= 15) console.log(rowOf(name, rs)); } }
  // Stop test, same trades both ways: POC 0.5-4 ATR under the close. Stop under the POC (0.25 ATR below it) vs a stop the same width placed by ATR (same risk) — identical risk, so any gap is the POC's.
  const sub = trades.filter(x => x.d >= 0.5 && x.d <= 4);
  for (const [tag, T] of [["target 2R", 2], ["target 3R", 3]]) { console.log(`\n=== STOP UNDER POC vs SAME-RISK PLAIN STOP, ${tag} (POC 0.5-4 ATR under the close, n=${sub.length}) ===`);
    const pocStop = x => { const sp = (x.P.c - (x.P.poc - 0.25 * x.P.atr)) / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * T, maxHold: 120 }); };
    // same width, but the plain stop is a fixed width taken from the shipped rule (2 ATR) when the POC stop is wider/narrower: compare against 2 ATR as the app default too
    const plain2 = x => { const sp = 2 * x.P.atr / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * T, maxHold: 120 }); };
    const widthMatched = x => { const sp = (x.P.c - (x.P.poc - 0.25 * x.P.atr)) / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * T, maxHold: 120 }); };
    console.log(rowOf("stop under POC", sub.map(pocStop).filter(Boolean)));
    console.log(rowOf("plain 2 ATR stop (app default)", sub.map(plain2).filter(Boolean)));
    const avgWd = sub.reduce((p, x) => p + (x.P.c - (x.P.poc - 0.25 * x.P.atr)) / x.P.atr, 0) / sub.length;
    console.log(rowOf(`plain ${f2(avgWd)} ATR stop (same average width)`, sub.map(x => { const sp = avgWd * x.P.atr / x.S.c[x.t] * 100; return exitSim(x.S, x.t, { stop: sp, target: sp * T, maxHold: 120 }); }).filter(Boolean)));
    const avgW = sub.reduce((p, x) => p + (x.P.c - (x.P.poc - 0.25 * x.P.atr)) / x.P.atr, 0) / sub.length; console.log(`average POC-stop width ${f2(avgW)} ATR (plain is 2.00)`); }
}
