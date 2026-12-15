// backtest63: chart patterns from "The Chart Pattern Trading Book" that our scanner does not detect (research only; nothing here ships unless it beats random stocks).
//   node --max-old-space-size=12000 backtest63.mjs
// 20 years of daily bars, point-in-time S&P 500 members (lib41). A pattern fires on the close of day t; entry is the next open; 0.1% cost a side; stop and target come from the pattern's own geometry
// (written down before looking at results, no tuning); 40-day limit; stop is checked before target within a bar. Each trade is compared with 5 random members bought the same day with the SAME stop and
// target distances (mirrored for shorts), averaged per date; t is over dates. 2006-2016 and 2017-2026 are shown separately. Rules (daily bars, pivots = 5 bars each side as in patterns43):
//  Rectangle: two flat highs and two flat lows (each within 2%), height 4-20%, at least 15 bars, trend before it (50-day average); first close beyond the side in the trend's direction. Target = height, stop = other side.
//  Bear flag: mirror of our bull flag (pole >= 20% in 15 bars, retrace <= 50%, narrowing range). Pennant (bull and bear): pole >= 15%, then 5-15 bars of lower highs and higher lows, retrace <= 50%, break in the pole's direction; target = pole, stop = far side.
//  Triple top / bottom: three pivots within 2.5% of each other, 5-40 bars apart, trend before; first close through the neckline; target = pattern height, stop = beyond the three.
//  Channel: last two pivot highs and lows make near-parallel lines (slope difference under 35%, slope over 0.08% of price a bar), 20+ bars, width 4%+. Breakout = first close through a line (target = width, stop = middle of channel);
//    bounce = low touches the line in the channel's direction and the day closes back away (target = other line, stop = 0.25 width beyond).
//  Expanding triangle (megaphone): highs 2%+ higher and lows 2%+ lower, 15+ bars; first close beyond the last high (long) or last low (short); target = height of the last swing, stop = other side.
//  Harmonics (Gartley, Bat, Butterfly, Crab), bullish and bearish: X-A-B-C from alternating pivots, B and C retracements within 0.06 of the textbook ratio, trigger the first day price trades to the D level
//    (0.786, 0.886, 1.27, 1.618 of XA) and closes back on the pattern side; stop 0.25 XA beyond D, target 0.618 of the C-D leg back. Cypher, Shark, diamond, rounding top/bottom and bump-and-run are NOT tested: no precise rules in the book.
import { data, memberAt, SPY, mean, f2, COST } from "./lib41.mjs";
import { addPivots } from "./patterns43.mjs";
const WARM = 260, SPLIT = "2017-01-01", K = 5, WIN = 130, HOLD = 40; data.delete("QQQ");
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
const maxOf = (a, f, t) => { let m = -Infinity; for (let i = f; i <= t; i++) m = Math.max(m, a[i]); return m; };
const minOf = (a, f, t) => { let m = Infinity; for (let i = f; i <= t; i++) m = Math.min(m, a[i]); return m; };
function det(S, t) {
  const ev = [], { c, h, l, o } = S; const H = [], L = [];
  for (let i = Math.max(K, t - WIN); i <= t - K; i++) { if (S.pivH[i]) H.push(i); if (S.pivL[i]) L.push(i); }
  const add = (name, dir, stop, target) => { const risk = Math.abs(c[t] - stop) / c[t], reward = Math.abs(target - c[t]) / c[t]; if (risk < 0.01 || risk > 0.25 || reward < 0.005) return; if (dir === 1 ? !(stop < c[t] && target > c[t]) : !(stop > c[t] && target < c[t])) return; ev.push({ name, dir, stop, target }); };
  const upBreak = (lv, from) => c[t] > lv && c[t - 1] <= lv && maxOf(c, from, t - 1) <= lv, dnBreak = (lv, from) => c[t] < lv && c[t - 1] >= lv && minOf(c, from, t - 1) >= lv;
  const Hw = H.filter(i => i >= t - 80), Lw = L.filter(i => i >= t - 80);
  if (Hw.length >= 2 && Lw.length >= 2) {
    const h1 = Hw.at(-2), h2 = Hw.at(-1), l1 = Lw.at(-2), l2 = Lw.at(-1), start = Math.min(h1, l1), end = Math.max(h2, l2);
    if (end - start >= 15) {
      const res = Math.max(h[h1], h[h2]), sup = Math.min(l[l1], l[l2]), height = (res - sup) / sup;
      // Rectangle
      if (Math.abs(h[h1] - h[h2]) / h[h1] <= 0.02 && Math.abs(l[l1] - l[l2]) / l[l1] <= 0.02 && height >= 0.04 && height <= 0.2) {
        const upTrend = c[start] > S.sma(start, 50);
        if (upTrend && upBreak(res, end)) add("Rectangle, up with the trend", 1, sup, c[t] + (res - sup));
        if (!upTrend && dnBreak(sup, end)) add("Rectangle, down with the trend", -1, res, c[t] - (res - sup));
      }
      // Channel
      const sH = (h[h2] - h[h1]) / (h2 - h1), sL = (l[l2] - l[l1]) / (l2 - l1), big = Math.max(Math.abs(sH), Math.abs(sL));
      if (sH * sL > 0 && Math.abs(sH - sL) <= 0.35 * big && big / c[t] >= 0.0008 && end - start >= 20) {
        const up = h[h2] + sH * (t - h2), upPrev = h[h2] + sH * (t - 1 - h2), lo = l[l2] + sL * (t - l2), loPrev = l[l2] + sL * (t - 1 - l2), width = up - lo;
        if (width / c[t] >= 0.04 && width > 0) {
          if (c[t] > up && c[t - 1] <= upPrev) add("Channel breakout, up", 1, up - 0.5 * width, c[t] + width);
          if (c[t] < lo && c[t - 1] >= loPrev) add("Channel breakout, down", -1, lo + 0.5 * width, c[t] - width);
          if (sH > 0 && l[t] <= lo * 1.005 && c[t] > lo && c[t] > o[t] && c[t - 1] > loPrev) add("Channel bounce, rising channel", 1, lo - 0.25 * width, up);
          if (sH < 0 && h[t] >= up * 0.995 && c[t] < up && c[t] < o[t] && c[t - 1] < upPrev) add("Channel bounce, falling channel", -1, up + 0.25 * width, lo);
        }
      }
      // Expanding triangle
      if (h[h2] >= 1.02 * h[h1] && l[l2] <= 0.98 * l[l1]) { const hh = h[h2] - l[l2];
        if (upBreak(h[h2], end)) add("Expanding triangle, break up", 1, l[l2], c[t] + hh);
        if (dnBreak(l[l2], end)) add("Expanding triangle, break down", -1, h[h2], c[t] - hh); }
    }
  }
  // Triple top / bottom
  if (H.length >= 3) { const [i1, i2, i3] = H.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 40 && i3 - i2 >= 5 && i3 - i2 <= 40 && t - i3 <= 30) { const tops = [h[i1], h[i2], h[i3]], top = Math.max(...tops), mid = mean(tops);
      if ((top - Math.min(...tops)) / mid <= 0.025 && c[i1] > S.sma(i1, 50)) { const neck = minOf(l, i1, i3); if ((mid - neck) / mid >= 0.05 && dnBreak(neck, i3)) add("Triple top", -1, top, neck - (top - neck)); } } }
  if (L.length >= 3) { const [i1, i2, i3] = L.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 40 && i3 - i2 >= 5 && i3 - i2 <= 40 && t - i3 <= 30) { const bots = [l[i1], l[i2], l[i3]], bot = Math.min(...bots), mid = mean(bots);
      if ((Math.max(...bots) - bot) / mid <= 0.025 && c[i1] < S.sma(i1, 50)) { const neck = maxOf(h, i1, i3); if ((neck - mid) / mid >= 0.05 && upBreak(neck, i3)) add("Triple bottom", 1, bot, neck + (neck - bot)); } } }
  // Bear flag and pennants
  if (t >= 40) {
    let pHi = t - 16; for (let i = t - 16; i <= t - 1; i++) if (h[i] > h[pHi]) pHi = i;
    if (pHi <= t - 4) { let lowPole = Infinity, lpi = pHi; for (let i = pHi - 15; i <= pHi; i++) if (l[i] < lowPole) { lowPole = l[i]; lpi = i; }
      if (h[pHi] / lowPole - 1 >= 0.15) { const fH = maxOf(h, pHi + 1, t - 1), fL = minOf(l, pHi + 1, t - 1), n = t - 1 - pHi, mid = pHi + 1 + Math.floor(n / 2);
        if (n >= 5 && n <= 15 && (h[pHi] - fL) / (h[pHi] - lowPole) <= 0.5 && maxOf(h, mid, t - 1) < maxOf(h, pHi + 1, mid - 1) && minOf(l, mid, t - 1) > minOf(l, pHi + 1, mid - 1) && upBreak(fH, pHi + 1)) add("Bull pennant", 1, fL, c[t] + (h[pHi] - lowPole)); } }
    let pLo = t - 16; for (let i = t - 16; i <= t - 1; i++) if (l[i] < l[pLo]) pLo = i;
    if (pLo <= t - 4) { let highPole = -Infinity, hpi = pLo; for (let i = pLo - 15; i <= pLo; i++) if (h[i] > highPole) { highPole = h[i]; hpi = i; }
      if (1 - l[pLo] / highPole >= 0.15) { const fH = maxOf(h, pLo + 1, t - 1), fL = minOf(l, pLo + 1, t - 1), n = t - 1 - pLo, mid = pLo + 1 + Math.floor(n / 2);
        if (n >= 5 && n <= 15 && (fH - l[pLo]) / (highPole - l[pLo]) <= 0.5 && maxOf(h, mid, t - 1) < maxOf(h, pLo + 1, mid - 1) && minOf(l, mid, t - 1) > minOf(l, pLo + 1, mid - 1) && dnBreak(fL, pLo + 1)) add("Bear pennant", -1, fH, c[t] - (highPole - l[pLo]));
        if (1 - l[pLo] / highPole >= 0.2) { let fr = 0, pr = 0; for (let i = pLo + 1; i <= t - 1; i++) fr += h[i] - l[i]; for (let i = hpi; i <= pLo; i++) pr += h[i] - l[i];
          if (n >= 3 && (fH - l[pLo]) / (highPole - l[pLo]) <= 0.5 && fr / n <= 0.8 * (pr / (pLo - hpi + 1)) && dnBreak(fL, pLo + 1)) add("Bear flag", -1, fH, c[t] - (highPole - l[pLo])); } } }
  }
  // Harmonics from the last four alternating pivots
  { const P = []; for (let i = Math.max(K, t - 160); i <= t - K; i++) { const isH = S.pivH[i], isL = S.pivL[i]; if (isH === isL) continue; const ty = isH ? 1 : -1;
      if (P.length && P[P.length - 1].ty === ty) { const q = P[P.length - 1]; if (ty === 1 ? h[i] > h[q.i] : l[i] < l[q.i]) P[P.length - 1] = { i, ty }; } else P.push({ i, ty }); }
    if (P.length >= 4) { const [X, A, B, C] = P.slice(-4), bull = X.ty === -1;
      const px = p => p.ty === 1 ? h[p.i] : l[p.i], xv = px(X), av = px(A), bv = px(B), cv = px(C), XA = Math.abs(av - xv), AB = Math.abs(av - bv), BC = Math.abs(cv - bv);
      if (XA / c[t] >= 0.06 && AB > 0 && t - C.i >= 3 && t - C.i <= 60) { const rB = AB / XA, rC = BC / AB;
        const defs = [["Gartley", 0.618, 0.618, 0.786], ["Bat", 0.44, 0.06 + 0.0, 0.886], ["Butterfly", 0.786, 0.06, 1.27], ["Crab", 0.5, 0.12, 1.618]];
        for (const [nm, rb, tol, dr] of defs) { if (Math.abs(rB - rb) > (nm === "Gartley" || nm === "Butterfly" ? 0.06 : nm === "Bat" ? 0.07 : 0.12) || rC < 0.382 || rC > 0.886) continue;
          const D = bull ? av - dr * XA : av + dr * XA, stop = bull ? D - 0.25 * XA : D + 0.25 * XA;
          const touched = bull ? minOf(l, C.i + 1, t - 1) <= D : maxOf(h, C.i + 1, t - 1) >= D; if (touched) continue;
          if (bull ? (l[t] <= D && c[t] >= D) : (h[t] >= D && c[t] <= D)) add(`${nm}, ${bull ? "bullish" : "bearish"}`, bull ? 1 : -1, stop, bull ? D + 0.618 * (cv - D) : D - 0.618 * (D - cv)); } } } }
  return ev;
}
function bracket(S, t, dir, spct, tpct, H) { const e = t + 1; if (e + H > S.n) return NaN; const en = S.o[e], stop = dir === 1 ? en * (1 - spct) : en * (1 + spct), tgt = dir === 1 ? en * (1 + tpct) : en * (1 - tpct);
  const ret = x => dir * (x / en - 1);
  for (let k = e; k < e + H; k++) { if (k > e && (dir === 1 ? S.o[k] <= stop : S.o[k] >= stop)) return ret(S.o[k]); if (dir === 1 ? S.l[k] <= stop : S.h[k] >= stop) return ret(stop);
    if (k > e && (dir === 1 ? S.o[k] >= tgt : S.o[k] <= tgt)) return ret(S.o[k]); if (dir === 1 ? S.h[k] >= tgt : S.l[k] <= tgt) return ret(tgt); }
  return ret(S.c[e + H - 1]); }

const events = new Map(), stocks = []; let nDays = 0;
for (const [sym, S] of data) { if (sym === "SPY") continue; const si = stocks.push(S) - 1; addPivots(S); const lastAt = new Map();
  for (let t = WARM; t < S.n - HOLD - 2; t++) { const d = S.d[t], j = SPY.dateIdx.get(d); if (j === undefined || !memberAt(sym, d) || S.hasBad(t - 255, t + HOLD + 2)) continue; nDays++;
    for (const e of det(S, t)) { if (t - (lastAt.get(e.name) ?? -99) < 20) continue; lastAt.set(e.name, t); const c = S.c[t]; const rec = { si, t, j, dir: e.dir, spct: Math.abs(e.stop / c - 1), tpct: Math.abs(e.target / c - 1) };
      (events.get(e.name) || events.set(e.name, []).get(e.name)).push(rec); } } }
const byDate = new Map(); stocks.forEach((S, si) => { for (let t = WARM; t < S.n - HOLD - 2; t++) { const j = SPY.dateIdx.get(S.d[t]); if (j !== undefined) (byDate.get(j) || byDate.set(j, []).get(j)).push([si, t]); } });
let seed = 63; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log(`${nDays} stock-days scanned (S&P 500 members, ${SPY.d[WARM]} to ${SPY.d[SPY.n - HOLD - 3]}), ${[...events.values()].reduce((s, a) => s + a.length, 0)} pattern events.`);
console.log("Per pattern: events, win% and average net per trade (own stop and target, 40-day limit, 0.1% a side), average reward:risk, win% of 5 random same-day stocks with the same distances, edge over them (per-date average, t), then edge 2006-16 and 2017-26.\n");
const rows = [];
for (const [name, list] of events) { if (list.length < 40) { rows.push({ name, n: list.length }); continue; } const dir = list[0].dir, r = [], rw = [], rnw = [], per = new Map();
  for (const ev of list) { const S = stocks[ev.si], v = bracket(S, ev.t, dir, ev.spct, ev.tpct, HOLD); if (!Number.isFinite(v)) continue; const pool = byDate.get(ev.j), cs = [];
    for (let k = 0; k < 5; k++) { const [s2, t2] = pool[Math.floor(rnd() * pool.length)]; const u = bracket(stocks[s2], t2, dir, ev.spct, ev.tpct, HOLD); if (Number.isFinite(u)) cs.push(u); } if (!cs.length) continue;
    r.push((v - 2 * COST) * 100); rw.push(ev.tpct / ev.spct); rnw.push(cs.filter(x => x - 2 * COST > 0).length / cs.length); let p = per.get(ev.j); if (!p) per.set(ev.j, p = [0, 0]); p[0] += (v - mean(cs)) * 100; p[1]++; }
  const a = [], b = []; for (const [j, p] of per) (SPY.d[j] >= SPLIT ? b : a).push(p[0] / p[1]); const all = a.concat(b);
  rows.push({ name, n: r.length, win: r.filter(x => x > 0).length / r.length * 100, avg: mean(r), rr: mean(rw), rwin: mean(rnw) * 100, ex: mean(all), t: tstat(all), exA: mean(a), tA: tstat(a), exB: mean(b), tB: tstat(b), dates: per.size }); }
rows.sort((x, y) => (y.t ?? -99) - (x.t ?? -99));
for (const r of rows) console.log(r.win === undefined ? `${r.name.padEnd(36)} only ${r.n} events, skipped` : `${r.name.padEnd(36)} n ${String(r.n).padStart(5)} win ${f2(r.win, 1).padStart(5)}% avg ${f2(r.avg).padStart(6)}% R:R ${f2(r.rr, 1)} | random win ${f2(r.rwin, 1).padStart(5)}% | edge ${f2(r.ex).padStart(6)}% (t ${f2(r.t, 1).padStart(5)}, ${r.dates} dates) | 2006-16 ${f2(r.exA)}% (t ${f2(r.tA, 1)}) | 2017-26 ${f2(r.exB)}% (t ${f2(r.tB, 1)})`);
console.log(`\n${rows.filter(r => r.win !== undefined).length} pattern-direction rows tested, so a single |t| near 2 is expected by chance; treat only |t| >= 3 in BOTH halves as a finding.`);
