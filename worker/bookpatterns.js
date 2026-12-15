// Chart patterns from "The Chart Pattern Trading Book", each read on the time frame the book recommends for it (information only).
// One detector for every pattern (ported unchanged from research/pattern-backtest/patterns64.mjs): thresholds scale with the bar size (14-bar ATR as a share of price against 2% on daily
// bars), bar counts do not. Rules were fixed before testing. research/pattern-backtest/backtest63.mjs (daily, 20 years) and backtest64.mjs (the book's own time frames: 4-hour and 1-hour
// on 3 years of hourly bars, 30- and 15-minute on 73 days of 5-minute bars) found no pattern that beat random stocks given the same stop and target, so nothing in the score, stop or ranking reads this.
const BOOK_K = 5, BOOK_WIN = 130;
function bookAddPivots(S) { const { n, h, l, c } = S; S.pivH = new Array(n).fill(false); S.pivL = new Array(n).fill(false);
  for (let i = BOOK_K; i < n - BOOK_K; i++) { let hi = true, lo = true; for (let j = i - BOOK_K; j <= i + BOOK_K; j++) { if (j === i) continue; if (h[j] > h[i] || (j < i && h[j] === h[i])) hi = false; if (l[j] < l[i] || (j < i && l[j] === l[i])) lo = false; } S.pivH[i] = hi; S.pivL[i] = lo; }
  const cs = [0]; for (const x of c) cs.push(cs[cs.length - 1] + x); S.sma = (i, p) => i + 1 >= p ? (cs[i + 1] - cs[i + 1 - p]) / p : NaN; return S; }
const bookMax = (a, f, t) => { let m = -Infinity; for (let i = f; i <= t; i++) m = Math.max(m, a[i]); return m; };
const bookMin = (a, f, t) => { let m = Infinity; for (let i = f; i <= t; i++) m = Math.min(m, a[i]); return m; };
const bookMean = a => a.reduce((x, y) => x + y, 0) / a.length;
function bookDetectAll(S, t, s = 1) {
  const ev = [], { c, h, l, o } = S, H = [], L = [];
  for (let i = Math.max(BOOK_K, t - BOOK_WIN); i <= t - BOOK_K; i++) { if (S.pivH[i]) H.push(i); if (S.pivL[i]) L.push(i); }
  const add = (name, dir, stop, target) => { const risk = Math.abs(c[t] - stop) / c[t], reward = Math.abs(target - c[t]) / c[t]; if (risk < 0.01 * s || risk > 0.25 * s || reward < 0.005 * s) return;
    if (dir === 1 ? !(stop < c[t] && target > c[t]) : !(stop > c[t] && target < c[t])) return; ev.push({ name, dir, stop, target }); };
  const up = (lv, from) => c[t] > lv && c[t - 1] <= lv && bookMax(c, from, t - 1) <= lv, dn = (lv, from) => c[t] < lv && c[t - 1] >= lv && bookMin(c, from, t - 1) >= lv;
  // ---- the 11 patterns we already detect (patterns43.mjs) ----
  if (L.length >= 2) { const i2 = L.at(-1), i1 = L.at(-2), gap = i2 - i1;
    if (gap >= 15 && gap <= 60 && t - i2 <= 40 && Math.abs(l[i2] - l[i1]) / l[i1] <= 0.03 * s) { const neck = bookMax(h, i1, i2), bottom = Math.min(l[i1], l[i2]);
      if (neck / Math.max(l[i1], l[i2]) - 1 >= 0.07 * s && c[i1] < S.sma(i1, 50) && bottom <= (1 - 0.1 * s) * bookMax(h, Math.max(0, i1 - 40), i1) && up(neck, i2)) add("Double bottom", 1, bottom, neck + (neck - bottom)); } }
  if (H.length >= 2) { const i2 = H.at(-1), i1 = H.at(-2), gap = i2 - i1;
    if (gap >= 15 && gap <= 60 && t - i2 <= 40 && Math.abs(h[i2] - h[i1]) / h[i1] <= 0.03 * s) { const neck = bookMin(l, i1, i2), top = Math.max(h[i1], h[i2]);
      if (Math.min(h[i1], h[i2]) / neck - 1 >= 0.07 * s && c[i1] > S.sma(i1, 50) && top >= (1 + 0.1 * s) * bookMin(l, Math.max(0, i1 - 40), i1) && dn(neck, i2)) add("Double top", -1, top, neck - (top - neck)); } }
  if (H.length >= 3) { const [i1, i2, i3] = H.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 50 && i3 - i2 >= 5 && i3 - i2 <= 50 && t - i3 <= 40) { const head = h[i2], ls = h[i1], rs = h[i3];
      if (head >= (1 + 0.03 * s) * Math.max(ls, rs) && Math.abs(ls - rs) / ((ls + rs) / 2) <= 0.05 * s) { const t1 = bookMin(l, i1, i2), t2 = bookMin(l, i2, i3), neck = (t1 + t2) / 2;
        if (Math.abs(t1 - t2) / neck <= 0.04 * s && c[i1] > S.sma(i1, 50) && dn(neck, i3)) add("Head and shoulders", -1, rs, neck - (head - neck)); } } }
  if (L.length >= 3) { const [i1, i2, i3] = L.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 50 && i3 - i2 >= 5 && i3 - i2 <= 50 && t - i3 <= 40) { const head = l[i2], ls = l[i1], rs = l[i3];
      if (head <= (1 - 0.03 * s) * Math.min(ls, rs) && Math.abs(ls - rs) / ((ls + rs) / 2) <= 0.05 * s) { const p1 = bookMax(h, i1, i2), p2 = bookMax(h, i2, i3), neck = (p1 + p2) / 2;
        if (Math.abs(p1 - p2) / neck <= 0.04 * s && c[i1] < S.sma(i1, 50) && up(neck, i3)) add("Inverse head and shoulders", 1, rs, neck + (neck - head)); } } }
  const Hw = H.filter(i => i >= t - 80), Lw = L.filter(i => i >= t - 80);
  if (Hw.length >= 2 && Lw.length >= 2) { const h1 = Hw.at(-2), h2 = Hw.at(-1), l1 = Lw.at(-2), l2 = Lw.at(-1), span = Math.max(h2, l2) - Math.min(h1, l1), start = Math.min(h1, l1), end = Math.max(h2, l2);
    if (span >= 15) { const flatTop = Math.abs(h[h1] - h[h2]) / h[h1] <= 0.015 * s, flatBot = Math.abs(l[l1] - l[l2]) / l[l1] <= 0.015 * s;
      const risingLows = l[l2] >= (1 + 0.01 * s) * l[l1], fallingHighs = h[h2] <= (1 - 0.01 * s) * h[h1], fallingLows = l[l2] <= (1 - 0.01 * s) * l[l1], risingHighs = h[h2] >= (1 + 0.01 * s) * h[h1];
      const res = Math.max(h[h1], h[h2]), sup = Math.min(l[l1], l[l2]);
      if (flatTop && risingLows && c[h1] > S.sma(h1, 50) && up(res, end)) add("Ascending triangle", 1, l[l2], res + (res - l[l1]));
      if (flatBot && fallingHighs && c[l1] < S.sma(l1, 50) && dn(sup, end)) add("Descending triangle", -1, h[h2], sup - (h[h1] - sup));
      if (fallingHighs && risingLows) { const height = h[h1] - l[l1]; if (up(h[h2], end)) add("Symmetrical triangle (up)", 1, l[l2], h[h2] + height); if (dn(l[l2], end)) add("Symmetrical triangle (down)", -1, h[h2], l[l2] - height); }
      const sH = (h[h2] - h[h1]) / (h2 - h1), sL = (l[l2] - l[l1]) / (l2 - l1);
      if (fallingHighs && fallingLows && sH < sL) { const upper = h[h2] + sH * (t - h2), prev = h[h2] + sH * (t - 1 - h2); if (c[t] > upper && c[t - 1] <= prev) add("Falling wedge", 1, l[l2], upper + (h[h1] - l[l1])); }
      if (risingHighs && risingLows && sL > sH) { const lower = l[l2] + sL * (t - l2), prev = l[l2] + sL * (t - 1 - l2); if (c[t] < lower && c[t - 1] >= prev) add("Rising wedge", -1, h[h2], lower - (h[h1] - l[l1])); }
      // ---- new: rectangle, channel, expanding triangle ----
      const height = (res - sup) / sup;
      if (Math.abs(h[h1] - h[h2]) / h[h1] <= 0.02 * s && Math.abs(l[l1] - l[l2]) / l[l1] <= 0.02 * s && height >= 0.04 * s && height <= 0.2 * s) { const upTrend = c[start] > S.sma(start, 50);
        if (upTrend && up(res, end)) add("Rectangle, up with the trend", 1, sup, c[t] + (res - sup)); if (!upTrend && dn(sup, end)) add("Rectangle, down with the trend", -1, res, c[t] - (res - sup)); }
      const big = Math.max(Math.abs(sH), Math.abs(sL));
      if (sH * sL > 0 && Math.abs(sH - sL) <= 0.35 * big && big / c[t] >= 0.0008 * s && end - start >= 20) { const upL = h[h2] + sH * (t - h2), upP = h[h2] + sH * (t - 1 - h2), lo = l[l2] + sL * (t - l2), loP = l[l2] + sL * (t - 1 - l2), width = upL - lo;
        if (width / c[t] >= 0.04 * s && width > 0) { if (c[t] > upL && c[t - 1] <= upP) add("Channel breakout, up", 1, upL - 0.5 * width, c[t] + width); if (c[t] < lo && c[t - 1] >= loP) add("Channel breakout, down", -1, lo + 0.5 * width, c[t] - width);
          if (sH > 0 && l[t] <= lo * 1.005 && c[t] > lo && c[t] > o[t] && c[t - 1] > loP) add("Channel bounce, rising channel", 1, lo - 0.25 * width, upL);
          if (sH < 0 && h[t] >= upL * 0.995 && c[t] < upL && c[t] < o[t] && c[t - 1] < upP) add("Channel bounce, falling channel", -1, upL + 0.25 * width, lo); } }
      if (h[h2] >= (1 + 0.02 * s) * h[h1] && l[l2] <= (1 - 0.02 * s) * l[l1]) { const hh = h[h2] - l[l2]; if (up(h[h2], end)) add("Expanding triangle, break up", 1, l[l2], c[t] + hh); if (dn(l[l2], end)) add("Expanding triangle, break down", -1, h[h2], c[t] - hh); }
      // trendline bounce: line through the last two pivot lows (rising) or highs (falling)
      if (c[t] > S.sma(t, 50) && l[l2] >= (1 + 0.01 * s) * l[l1] && l2 - l1 >= 8) { const line = l[l2] + sL * (t - l2), prev = l[l2] + sL * (t - 1 - l2), atr = S.atr14[t], tgt = Math.max(...Hw.map(i => h[i]));
        if (l[t] <= line * (1 + 0.005 * s) && l[t] >= line * (1 - 0.003 * s) && c[t] > line && c[t] > o[t] && c[t - 1] > prev && atr > 0 && tgt > c[t] + 1.5 * atr) add("Trendline bounce, rising", 1, line - atr, tgt); }
      if (c[t] < S.sma(t, 50) && h[h2] <= (1 - 0.01 * s) * h[h1] && h2 - h1 >= 8) { const line = h[h2] + sH * (t - h2), prev = h[h2] + sH * (t - 1 - h2), atr = S.atr14[t], tgt = Math.min(...Lw.map(i => l[i]));
        if (h[t] >= line * (1 - 0.005 * s) && h[t] <= line * (1 + 0.003 * s) && c[t] < line && c[t] < o[t] && c[t - 1] < prev && atr > 0 && tgt < c[t] - 1.5 * atr) add("Trendline bounce, falling", -1, line + atr, tgt); } } }
  // ---- bull flag (ours), bear flag, pennants ----
  if (t >= 40) {
    let p = t - 16; for (let i = t - 16; i <= t - 1; i++) if (h[i] > h[p]) p = i;
    if (p <= t - 4) { let lowPole = Infinity, lpi = p; for (let i = p - 15; i <= p; i++) if (l[i] < lowPole) { lowPole = l[i]; lpi = i; }
      const pole = h[p] / lowPole - 1;
      if (pole >= 0.15 * s) { const fH = bookMax(h, p + 1, t - 1), fL = bookMin(l, p + 1, t - 1), n = t - 1 - p, mid = p + 1 + Math.floor(n / 2);
        if (pole >= 0.2 * s) { let fr = 0, pr = 0; for (let i = p + 1; i <= t - 1; i++) fr += h[i] - l[i]; for (let i = lpi; i <= p; i++) pr += h[i] - l[i];
          if ((h[p] - fL) / (h[p] - lowPole) <= 0.5 && fr / (t - 1 - p) <= 0.8 * (pr / (p - lpi + 1)) && up(fH, p + 1)) add("Bull flag", 1, fL, fH + (h[p] - lowPole)); }
        if (n >= 5 && n <= 15 && (h[p] - fL) / (h[p] - lowPole) <= 0.5 && bookMax(h, mid, t - 1) < bookMax(h, p + 1, mid - 1) && bookMin(l, mid, t - 1) > bookMin(l, p + 1, mid - 1) && up(fH, p + 1)) add("Bull pennant", 1, fL, c[t] + (h[p] - lowPole)); } }
    let q = t - 16; for (let i = t - 16; i <= t - 1; i++) if (l[i] < l[q]) q = i;
    if (q <= t - 4) { let highPole = -Infinity, hpi = q; for (let i = q - 15; i <= q; i++) if (h[i] > highPole) { highPole = h[i]; hpi = i; }
      const pole = 1 - l[q] / highPole;
      if (pole >= 0.15 * s) { const fH = bookMax(h, q + 1, t - 1), fL = bookMin(l, q + 1, t - 1), n = t - 1 - q, mid = q + 1 + Math.floor(n / 2), ret = (fH - l[q]) / (highPole - l[q]);
        if (n >= 5 && n <= 15 && ret <= 0.5 && bookMax(h, mid, t - 1) < bookMax(h, q + 1, mid - 1) && bookMin(l, mid, t - 1) > bookMin(l, q + 1, mid - 1) && dn(fL, q + 1)) add("Bear pennant", -1, fH, c[t] - (highPole - l[q]));
        if (pole >= 0.2 * s) { let fr = 0, pr = 0; for (let i = q + 1; i <= t - 1; i++) fr += h[i] - l[i]; for (let i = hpi; i <= q; i++) pr += h[i] - l[i];
          if (n >= 3 && ret <= 0.5 && fr / n <= 0.8 * (pr / (q - hpi + 1)) && dn(fL, q + 1)) add("Bear flag", -1, fH, c[t] - (highPole - l[q])); } } }
  }
  // ---- cup and handle (ours) and rounding bottom / top (cup without a handle, 30 to 60 bars) ----
  if (t >= 140) {
    for (const W2 of [35, 50, 70, 100, 130]) { let hit = null; for (const hh of [5, 8, 12, 15]) { const c0 = t - hh, a = c0 - W2; if (a < 5) continue;
      const rimL = bookMax(h, a - 3, a + 3); let bottom = Infinity, b = a; for (let i = a + 3; i <= c0 - 3; i++) if (l[i] < bottom) { bottom = l[i]; b = i; }
      const depth = (rimL - bottom) / rimL; if (depth < 0.12 * s || depth > 0.35 * s || b < a + 0.25 * W2 || b > a + 0.75 * W2) continue;
      const rimR = bookMax(h, c0 - 4, c0); if (rimR < (1 - 0.08 * s) * rimL || rimR > (1 + 0.05 * s) * rimL) continue;
      const hHigh = bookMax(h, c0 + 1, t - 1), hLow = bookMin(l, c0 + 1, t - 1); if (hHigh > rimR * (1 + 0.01 * s)) continue;
      if ((rimR - hLow) / rimR > 0.12 * s || (rimR - hLow) > 0.5 * (rimR - bottom)) continue; if (c[t] > rimR && c[t - 1] <= rimR) { hit = { rimR, hLow, bottom }; break; } }
      if (hit) { add("Cup and handle", 1, hit.hLow, hit.rimR + (hit.rimR - hit.bottom)); break; } }
    for (const W2 of [30, 45, 60]) { const a = t - W2; if (a < 5) continue; const rimL = bookMax(h, a - 3, a + 3), rimLo = bookMin(l, a - 3, a + 3);
      let bottom = Infinity, b = a; for (let i = a + 3; i <= t - 3; i++) if (l[i] < bottom) { bottom = l[i]; b = i; } let top = -Infinity, tp = a; for (let i = a + 3; i <= t - 3; i++) if (h[i] > top) { top = h[i]; tp = i; }
      const depth = (rimL - bottom) / rimL, rimR = bookMax(h, t - 4, t - 1);
      if (depth >= 0.08 * s && depth <= 0.3 * s && b >= a + 0.3 * W2 && b <= a + 0.7 * W2 && rimR >= (1 - 0.05 * s) * rimL && rimR <= (1 + 0.05 * s) * rimL && l[a + Math.round(W2 / 4)] >= bottom + 0.3 * (rimL - bottom) && l[a + Math.round(3 * W2 / 4)] >= bottom + 0.3 * (rimL - bottom) && c[t] > rimR && c[t - 1] <= rimR) { add("Rounding bottom", 1, bottom, rimR + (rimR - bottom)); break; }
      const depthT = (top - rimLo) / top;
      if (depthT >= 0.08 * s && depthT <= 0.3 * s && tp >= a + 0.3 * W2 && tp <= a + 0.7 * W2 && bookMin(l, t - 4, t - 1) <= (1 + 0.05 * s) * rimLo && bookMin(l, t - 4, t - 1) >= (1 - 0.05 * s) * rimLo && h[a + Math.round(W2 / 4)] <= top - 0.3 * (top - rimLo) && h[a + Math.round(3 * W2 / 4)] <= top - 0.3 * (top - rimLo) && c[t] < bookMin(l, t - 4, t - 1) && c[t - 1] >= bookMin(l, t - 4, t - 1)) { add("Rounding top", -1, top, bookMin(l, t - 4, t - 1) - (top - rimLo)); break; } }
  }
  // ---- triple top / bottom ----
  if (H.length >= 3) { const [i1, i2, i3] = H.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 40 && i3 - i2 >= 5 && i3 - i2 <= 40 && t - i3 <= 30) { const tops = [h[i1], h[i2], h[i3]], top = Math.max(...tops), md = bookMean(tops);
      if ((top - Math.min(...tops)) / md <= 0.025 * s && c[i1] > S.sma(i1, 50)) { const neck = bookMin(l, i1, i3); if ((md - neck) / md >= 0.05 * s && dn(neck, i3)) add("Triple top", -1, top, neck - (top - neck)); } } }
  if (L.length >= 3) { const [i1, i2, i3] = L.slice(-3);
    if (i2 - i1 >= 5 && i2 - i1 <= 40 && i3 - i2 >= 5 && i3 - i2 <= 40 && t - i3 <= 30) { const bots = [l[i1], l[i2], l[i3]], bot = Math.min(...bots), md = bookMean(bots);
      if ((Math.max(...bots) - bot) / md <= 0.025 * s && c[i1] < S.sma(i1, 50)) { const neck = bookMax(h, i1, i3); if ((neck - md) / md >= 0.05 * s && up(neck, i3)) add("Triple bottom", 1, bot, neck + (neck - bot)); } } }
  // ---- harmonics from the last four alternating pivots (Gartley, Bat, Butterfly, Crab; Cypher has C beyond A) ----
  { const P = []; for (let i = Math.max(BOOK_K, t - 160); i <= t - BOOK_K; i++) { const iH = S.pivH[i], iL = S.pivL[i]; if (iH === iL) continue; const ty = iH ? 1 : -1;
      if (P.length && P.at(-1).ty === ty) { const q = P.at(-1); if (ty === 1 ? h[i] > h[q.i] : l[i] < l[q.i]) P[P.length - 1] = { i, ty }; } else P.push({ i, ty }); }
    if (P.length >= 4) { const [X, A, B, C] = P.slice(-4), bull = X.ty === -1, px = p => p.ty === 1 ? h[p.i] : l[p.i], xv = px(X), av = px(A), bv = px(B), cv = px(C), XA = Math.abs(av - xv), AB = Math.abs(av - bv), BC = Math.abs(cv - bv);
      if (XA / c[t] >= 0.06 * s && AB > 0 && t - C.i >= 3 && t - C.i <= 60) { const rB = AB / XA, rC = BC / AB, beyondA = bull ? cv > av : cv < av, tag = bull ? "bullish" : "bearish";
        const trig = (D, stop, nm, tgt) => { const touched = bull ? bookMin(l, C.i + 1, t - 1) <= D : bookMax(h, C.i + 1, t - 1) >= D; if (touched) return; if (bull ? (l[t] <= D && c[t] >= D) : (h[t] >= D && c[t] <= D)) add(`${nm}, ${tag}`, bull ? 1 : -1, stop, tgt); };
        if (!beyondA) { for (const [nm, rb, tol, dr] of [["Gartley", 0.618, 0.06, 0.786], ["Bat", 0.44, 0.07, 0.886], ["Butterfly", 0.786, 0.06, 1.27], ["Crab", 0.5, 0.12, 1.618]]) { if (Math.abs(rB - rb) > tol || rC < 0.382 || rC > 0.886) continue;
            const D = bull ? av - dr * XA : av + dr * XA; trig(D, bull ? D - 0.25 * XA : D + 0.25 * XA, nm, bull ? D + 0.618 * (cv - D) : D - 0.618 * (D - cv)); } }
        else { const XC = Math.abs(cv - xv), rXC = XC / XA; if (rB >= 0.382 && rB <= 0.618 && rXC >= 1.13 && rXC <= 1.414) { const D = bull ? cv - 0.786 * XC : cv + 0.786 * XC; trig(D, bull ? D - 0.25 * XC : D + 0.25 * XC, "Cypher", bull ? D + 0.618 * (cv - D) : D - 0.618 * (D - cv)); } } } } }
  return ev;
}

// Which patterns the book assigns to which time frame (the frame each was tested on).
const BOOK_FRAMES = {
  "Daily": ["Channel bounce, rising channel", "Channel bounce, falling channel"],
  "4H": ["Bull flag", "Inverse head and shoulders", "Double bottom", "Rectangle, up with the trend", "Rectangle, down with the trend", "Channel breakout, up", "Channel breakout, down", "Cypher, bullish", "Cypher, bearish", "Butterfly, bullish", "Butterfly, bearish", "Expanding triangle, break up", "Expanding triangle, break down"],
  "1H": ["Bear flag", "Bull pennant", "Bear pennant", "Double top", "Rising wedge", "Descending triangle", "Ascending triangle", "Expanding triangle, break up", "Expanding triangle, break down", "Gartley, bullish", "Gartley, bearish", "Crab, bullish", "Crab, bearish", "Trendline bounce, rising", "Trendline bounce, falling"],
  "30m": ["Head and shoulders", "Falling wedge", "Cup and handle", "Bat, bullish", "Bat, bearish"],
  "15m": ["Triple top", "Triple bottom", "Rounding bottom", "Rounding top"],
};
// `rows` are completed bars, oldest first: { date, open, high, low, close }. Returns the patterns (from the list the book gives this time frame) that triggered in the last `recent` bars, newest first,
// as { name, bias, timeframe, bars_ago, signal_price, stop, target, as_of }; null when there are too few bars. 30- and 15-minute bars come from one week of 5-minute bars (65 and 130 bars), so the
// largest patterns cannot form there.
function bookPatternReading(rows, timeframe, recent = 3) {
  const names = BOOK_FRAMES[timeframe];
  if (!names || !Array.isArray(rows) || rows.length < 60) return null;
  const n = rows.length, S = { n, o: rows.map(r => r.open), h: rows.map(r => r.high), l: rows.map(r => r.low), c: rows.map(r => r.close) };
  const tr = S.h.map((x, i) => i ? Math.max(x - S.l[i], Math.abs(x - S.c[i - 1]), Math.abs(S.l[i] - S.c[i - 1])) : x - S.l[i]);
  S.atr14 = new Array(n).fill(NaN); let sum = 0;
  for (let i = 0; i < n; i++) { sum += tr[i]; if (i >= 14) sum -= tr[i - 14]; if (i >= 13) S.atr14[i] = sum / 14; }
  bookAddPivots(S);
  const found = new Map();
  for (let t = n - 1; t >= Math.max(40, n - recent); t--) {
    const s = timeframe === "Daily" ? 1 : Math.min(1.5, Math.max(0.1, S.atr14[t] / S.c[t] / 0.02));
    if (!Number.isFinite(s)) continue;
    for (const e of bookDetectAll(S, t, s)) {
      if (!names.includes(e.name) || found.has(e.name)) continue;
      found.set(e.name, { name: e.name, bias: e.dir === 1 ? "bullish" : "bearish", timeframe, bars_ago: n - 1 - t, signal_price: +S.c[t].toFixed(4), stop: +e.stop.toFixed(4), target: +e.target.toFixed(4), as_of: String(rows[t].date) });
    }
  }
  return found.size ? [...found.values()].sort((a, b) => a.bars_ago - b.bars_ago) : null;
}
