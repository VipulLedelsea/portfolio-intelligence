// Market structure (swings, break of structure BOS, change of character CHoCH) from LuxAlgo's "Smart Money Concepts" indicator, ported to JavaScript.
// Original work (c) LuxAlgo, licensed under Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0): https://creativecommons.org/licenses/by-nc-sa/4.0/
// Source: LuxAlgo Library, "Smart Money Concepts (SMC)". This file is an adaptation of that Pine Script and is itself shared under CC BY-NC-SA 4.0 (see NOTICE.md at the repository root):
// it may be used for non-commercial purposes only, with attribution to LuxAlgo, and anything derived from it must carry the same license.
// Ported: leg and pivot detection (swing length 50, internal length 5, as the indicator's defaults), a BOS or CHoCH when a close crosses the latest pivot, and the internal-structure
// extra condition (an internal break only counts when the internal pivot is not the swing pivot). Not ported: drawing, order blocks, equal highs/lows, fair value gaps, premium/discount zones.
// Changes from the original: pivots are collected into arrays so the app can draw them; swing labels (HH, LH, HL, LL) follow the indicator's own rule (this pivot against the last of its kind).
// `h`, `l`, `c` are completed bars, oldest first. Returns { trend, sh, sl, shi, sli, swings, events }:
//   trend[t]      internal structure bias after bar t: 1 up, -1 down, 0 none yet (the indicator colours its candles by this)
//   sh/sl[t]      the internal pivot high / low a close would have to cross after bar t (NaN before one exists), shi/sli[t] the bar each was formed on
//   swings        internal pivots: { i, conf, kind: "H" | "L", price, label }, confirmed (conf) `internalLen` bars after they formed
//   events        every break: { i, scope: "internal" | "swing", tag: "BOS" | "CHoCH", dir: 1 | -1, level, from } (from = the bar index of the pivot that was crossed)
function luxStructureScan(h, l, c, swingLen = 50, internalLen = 5) {
  const n = c.length, trend = new Int8Array(n), sh = new Float64Array(n).fill(NaN), sl = new Float64Array(n).fill(NaN), shi = new Int32Array(n).fill(-1), sli = new Int32Array(n).fill(-1);
  const mk = () => ({ cur: NaN, last: NaN, crossed: false, idx: -1, hist: new Float64Array(n).fill(NaN) });
  const swingH = mk(), swingL = mk(), intH = mk(), intL = mk(), biasS = { v: 0 }, biasI = { v: 0 }, swings = [], events = [];
  const legs = { [swingLen]: { v: 0, prev: null }, [internalLen]: { v: 0, prev: null } };
  const update = (i, size, internal) => {
    const st = legs[size];
    if (i >= size) {
      let hi = -Infinity, lo = Infinity;
      for (let q = i - size + 1; q <= i; q++) { if (h[q] > hi) hi = h[q]; if (l[q] < lo) lo = l[q]; }
      if (h[i - size] > hi) st.v = 0; else if (l[i - size] < lo) st.v = 1;
    }
    const change = st.prev === null ? 0 : st.v - st.prev; st.prev = st.v;
    if (change === 1) { const p = internal ? intL : swingL; p.last = p.cur; p.cur = l[i - size]; p.crossed = false; p.idx = i - size;
      if (internal) swings.push({ i: p.idx, conf: i, kind: "L", price: p.cur, label: Number.isFinite(p.last) ? (p.cur > p.last ? "HL" : "LL") : "" }); }
    else if (change === -1) { const p = internal ? intH : swingH; p.last = p.cur; p.cur = h[i - size]; p.crossed = false; p.idx = i - size;
      if (internal) swings.push({ i: p.idx, conf: i, kind: "H", price: p.cur, label: Number.isFinite(p.last) ? (p.cur > p.last ? "HH" : "LH") : "" }); }
  };
  const structure = (i, internal) => {
    const bias = internal ? biasI : biasS, ph = internal ? intH : swingH, pl = internal ? intL : swingL, scope = internal ? "internal" : "swing";
    const prevH = i ? ph.hist[i - 1] : NaN, prevL = i ? pl.hist[i - 1] : NaN;
    // an internal break only counts when its pivot is not the swing pivot; with no swing pivot yet (a steady trend) it cannot be the same one
    const extraH = internal ? intH.cur !== swingH.cur : true, extraL = internal ? intL.cur !== swingL.cur : true;
    if (Number.isFinite(ph.cur) && Number.isFinite(prevH) && c[i] > ph.cur && c[i - 1] <= prevH && !ph.crossed && extraH) {
      events.push({ i, scope, tag: bias.v === -1 ? "CHoCH" : "BOS", dir: 1, level: ph.cur, from: ph.idx }); ph.crossed = true; bias.v = 1;
    }
    if (Number.isFinite(pl.cur) && Number.isFinite(prevL) && c[i] < pl.cur && c[i - 1] >= prevL && !pl.crossed && extraL) {
      events.push({ i, scope, tag: bias.v === 1 ? "CHoCH" : "BOS", dir: -1, level: pl.cur, from: pl.idx }); pl.crossed = true; bias.v = -1;
    }
  };
  for (let i = 0; i < n; i++) {
    update(i, swingLen, false); update(i, internalLen, true);
    swingH.hist[i] = swingH.cur; swingL.hist[i] = swingL.cur; intH.hist[i] = intH.cur; intL.hist[i] = intL.cur;
    structure(i, true); structure(i, false);
    trend[i] = biasI.v; sh[i] = intH.cur; sl[i] = intL.cur; shi[i] = intH.idx; sli[i] = intL.idx;
  }
  return { trend, sh, sl, shi, sli, swings, events };
}
