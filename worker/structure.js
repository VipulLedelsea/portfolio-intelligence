// Price-action structure: swing highs and lows, higher-high / higher-low sequences, break of structure (BOS), change of character (CHoCH) and range
// breakouts, read from completed daily bars. Swings, BOS and CHoCH use LuxAlgo's Smart Money Concepts logic (worker/luxsmc.js, CC BY-NC-SA 4.0, see NOTICE.md); the 20-day breakout is our own.
// Closes only: a wick through a level is not a break. The description below of `structureScan` is our earlier own swing rule, now used only for the 20-day breakout and by research/backtest59.
//   Swing        a bar whose high (low) is the highest (lowest) of the K bars on each side; confirmed K bars later, so nothing here looks ahead
//   BOS          a close beyond the latest swing in the direction the structure is already running (a trend continuation)
//   CHoCH        the first close beyond the latest swing against the running structure (a possible reversal); the structure then turns
//   Breakout     the first close above the prior 20-bar high (below the prior 20-bar low), flagged when volume is 1.4x the 50-day average or more
// `structureScan` gives the per-bar arrays (the backtest in research/pattern-backtest/backtest59.mjs reads the very same function);
// `priceStructure` turns the last bar into the drawing and state the idea chart shows; `structureVerdict` reads it for a long or a short idea.
// `rows` are completed daily bars, oldest first: { date, open, high, low, close, volume? }.
function structureScan(h, l, c, v, K = 5, N = 20) {
  const n = c.length;
  const trend = new Int8Array(n), event = new Int8Array(n), brk = new Int8Array(n), brkVol = new Uint8Array(n);
  const sh = new Float64Array(n).fill(NaN), sl = new Float64Array(n).fill(NaN), shi = new Int32Array(n).fill(-1), sli = new Int32Array(n).fill(-1);
  const swings = [];
  let curH = NaN, curHi = -1, hOpen = false, curL = NaN, curLi = -1, lOpen = false, lastPH = NaN, lastPL = NaN, tr = 0;
  let vsum = 0;
  for (let t = 0; t < n; t++) {
    const p = t - K;
    if (p >= K) {
      let hi = true, lo = true;
      for (let j = p - K; j <= p + K; j++) {
        if (j === p) continue;
        if (h[j] > h[p] || (j < p && h[j] === h[p])) hi = false;
        if (l[j] < l[p] || (j < p && l[j] === l[p])) lo = false;
      }
      if (hi) { swings.push({ i: p, conf: t, kind: "H", price: h[p], label: Number.isFinite(lastPH) ? (h[p] > lastPH ? "HH" : "LH") : "" }); lastPH = h[p]; curH = h[p]; curHi = p; hOpen = true; }
      if (lo) { swings.push({ i: p, conf: t, kind: "L", price: l[p], label: Number.isFinite(lastPL) ? (l[p] > lastPL ? "HL" : "LL") : "" }); lastPL = l[p]; curL = l[p]; curLi = p; lOpen = true; }
    }
    if (hOpen && c[t] > curH) { hOpen = false; event[t] = tr === 1 ? 1 : 2; tr = 1; }
    else if (lOpen && c[t] < curL) { lOpen = false; event[t] = tr === -1 ? -1 : -2; tr = -1; }
    trend[t] = tr; sh[t] = curH; sl[t] = curL; shi[t] = curHi; sli[t] = curLi;
    if (t >= N + 1) {
      let hh = -Infinity, ll = Infinity;
      for (let j = t - N; j < t; j++) { if (h[j] > hh) hh = h[j]; if (l[j] < ll) ll = l[j]; }
      let hhPrev = -Infinity, llPrev = Infinity;
      for (let j = t - 1 - N; j < t - 1; j++) { if (h[j] > hhPrev) hhPrev = h[j]; if (l[j] < llPrev) llPrev = l[j]; }
      if (c[t] > hh && c[t - 1] <= hhPrev) brk[t] = 1; else if (c[t] < ll && c[t - 1] >= llPrev) brk[t] = -1;
      if (brk[t] && v) { let s = 0, k = 0; for (let j = Math.max(0, t - 50); j < t; j++) if (v[j] > 0) { s += v[j]; k++; } if (k >= 20 && v[t] >= 1.4 * s / k) brkVol[t] = 1; }
    }
  }
  return { trend, event, brk, brkVol, sh, sl, shi, sli, swings };
}

// What the idea chart draws and the state the idea shows. Returns null when there are too few bars.
// { swings: [{ d, p, kind: "H" | "L", label }], events: [{ d, kind, level, from }], levels: { high, low }, breakout, state }
function priceStructure(rows, show = 90) {
  const n = Array.isArray(rows) ? rows.length : 0;
  if (n < 80 || typeof luxStructureScan !== "function") return null;
  const h = rows.map(r => r.high), l = rows.map(r => r.low), c = rows.map(r => r.close), v = rows.map(r => Number(r.volume) || 0), d = rows.map(r => String(r.date).slice(0, 10));
  // Swings, BOS and CHoCH come from LuxAlgo's Smart Money Concepts logic (worker/luxsmc.js, CC BY-NC-SA 4.0); the 20-day breakout is our own (structureScan).
  const S = structureScan(h, l, c, v), X = luxStructureScan(h, l, c), t = n - 1, first = Math.max(0, n - show), r2 = x => Math.round(x * 100) / 100;
  const kindOf = e => `${e.tag === "BOS" ? "BOS" : "CHOCH"}_${e.dir > 0 ? "UP" : "DOWN"}`;
  const swings = X.swings.filter(s => s.i >= first).slice(-10).map(s => ({ d: d[s.i], p: r2(s.price), kind: s.kind, label: s.label }));
  const events = X.events.filter(e => e.i >= first).map(e => ({ d: d[e.i], kind: kindOf(e), scope: e.scope, level: r2(e.level), from: e.from >= 0 ? d[e.from] : d[first] }));
  const recent = events.slice(-5);
  let breakout = null;
  for (let b = t; b >= Math.max(first, t - 9); b--) if (S.brk[b]) { breakout = { d: d[b], dir: S.brk[b] > 0 ? "UP" : "DOWN", age: t - b, volume: Boolean(S.brkVol[b]) }; break; }
  const highs = X.swings.filter(s => s.kind === "H").slice(-2), lows = X.swings.filter(s => s.kind === "L").slice(-2);
  const sequence = highs.length === 2 && lows.length === 2
    ? (highs[1].price > highs[0].price && lows[1].price > lows[0].price ? "HH+HL" : highs[1].price < highs[0].price && lows[1].price < lows[0].price ? "LH+LL" : "MIXED") : "MIXED";
  let last = null; for (let k = X.events.length - 1; k >= 0; k--) { const e = X.events[k]; if (e.i <= t - 60) break; last = { kind: kindOf(e), age: t - e.i, d: d[e.i] }; break; }
  return {
    swings, events: recent,
    levels: { high: Number.isFinite(X.sh[t]) ? { p: r2(X.sh[t]), d: d[X.shi[t]] } : null, low: Number.isFinite(X.sl[t]) ? { p: r2(X.sl[t]), d: d[X.sli[t]] } : null },
    breakout,
    state: { trend: X.trend[t] === 1 ? "UP" : X.trend[t] === -1 ? "DOWN" : "NONE", sequence, last_event: last, close: r2(c[t]) },
  };
}

// How the structure reads for an idea going `direction` ("LONG" | "SHORT"). `fresh` means a break or breakout in the idea's direction in the last 10 bars.
// reading: "for" when the structure runs the idea's way, "against" when it runs the other way or has just turned against it, otherwise "neutral".
// `stop_ref` is the swing the idea is invalidated under (a long) or over (a short): the latest swing low (high).
function structureVerdict(ps, direction) {
  if (!ps || !ps.state) return null;
  const long = direction !== "SHORT", s = ps.state, want = long ? "UP" : "DOWN", dirTag = long ? "_UP" : "_DOWN", otherTag = long ? "_DOWN" : "_UP";
  const ev = s.last_event, evFresh = ev && ev.age <= 10;
  const breakoutFresh = ps.breakout && ps.breakout.dir === want && ps.breakout.age <= 10;
  const fresh = Boolean((evFresh && ev.kind.endsWith(dirTag)) || breakoutFresh);
  const turnedAgainst = Boolean(evFresh && ev.kind.startsWith("CHOCH") && ev.kind.endsWith(otherTag));
  const aligned = s.trend === want;
  const reading = aligned && !turnedAgainst ? "for" : (s.trend !== "NONE" && !aligned) || turnedAgainst ? "against" : "neutral";
  const ref = long ? ps.levels.low : ps.levels.high;
  const parts = [];
  parts.push(aligned ? `structure runs ${long ? "up" : "down"}${s.sequence === (long ? "HH+HL" : "LH+LL") ? ` (${long ? "higher highs and higher lows" : "lower highs and lower lows"})` : ""}` : s.trend === "NONE" ? "no clear structure yet" : `structure runs ${long ? "down" : "up"}`);
  if (fresh) parts.push(breakoutFresh && !(evFresh && ev.kind.endsWith(dirTag)) ? `${ps.breakout.age ? ps.breakout.age + " days ago" : "today"} a ${long ? "20-day high" : "20-day low"} breakout${ps.breakout.volume ? " on heavy volume" : ""}` : `${ev.kind.startsWith("BOS") ? "break of structure" : "change of character"} ${ev.age ? ev.age + " days ago" : "today"}`);
  if (turnedAgainst) parts.push(`change of character against it ${ev.age ? ev.age + " days ago" : "today"}`);
  return { reading, aligned, fresh, turned_against: turnedAgainst, text: parts.join("; "), stop_ref: ref ? ref.p : null };
}
