// Our own trend overlays, drawn on the idea chart for information only (nothing in the score, stop or exit reads them).
// They are inspired by the public description of trend-toolkit indicators, but every rule here is our own and not a copy of any
// closed-source script. Tested in research/pattern-backtest/backtest50.mjs and backtest51.mjs: the overlays added no edge to the
// Supertrend entries, so they are context, not signals.
//   Smart Trail    a ratcheting trailing line, 2.5 ATR from the best close; it flips when a close crosses it
//   Trend Catcher  a Kaufman adaptive moving average (10 bars): fast when price trends, flat when it chops
//   Reversal Zones the 20-day EMA plus and minus 2.5 ATR; a close outside the band is stretched
//   Markers        CONFIRM_UP / CONFIRM_DOWN: the Catcher turns while price is on the trail's side;
//                  BOTTOM / TOP: a close outside a zone with RSI(14) under 30 / over 70
// `toolkitSignal` turns the newest CONFIRM_UP into a long idea: the Trend toolkit scanner (backtest50.mjs, 'Confirmation strong+').
// `rows` are completed daily bars, oldest first: { date, open, high, low, close }. Returns the last `show` bars of each line
// ({ d: "YYYY-MM-DD", v }) and a short state, or null when there are too few bars.
function signalOverlays(rows, show = 60) {
  const n = Array.isArray(rows) ? rows.length : 0;
  if (n < 80) return null;
  const TRAIL_ATR = 2.5, ZONE_ATR = 2.5, KAMA_N = 10;
  const h = rows.map(r => r.high), l = rows.map(r => r.low), c = rows.map(r => r.close), d = rows.map(r => String(r.date).slice(0, 10));
  const tr = h.map((x, i) => i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]);
  const atr = new Array(n).fill(NaN);
  for (let i = 13, s = 0; i < n; i++) { s = 0; for (let j = i - 13; j <= i; j++) s += tr[j]; atr[i] = s / 14; }
  const ema = new Array(n).fill(NaN); ema[0] = c[0];
  for (let i = 1; i < n; i++) ema[i] = c[i] * (2 / 21) + ema[i - 1] * (19 / 21);
  // RSI(14), Wilder smoothing
  const rsi = new Array(n).fill(NaN); { let ag = 0, al = 0;
    for (let i = 1; i < n; i++) { const ch = c[i] - c[i - 1], g = Math.max(ch, 0), ls = Math.max(-ch, 0);
      if (i <= 14) { ag += g / 14; al += ls / 14; } else { ag = (ag * 13 + g) / 14; al = (al * 13 + ls) / 14; }
      if (i >= 14) rsi[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
  // Kaufman adaptive moving average
  const kama = new Array(n).fill(NaN), fast = 2 / 3, slow = 2 / 31; kama[KAMA_N] = c[KAMA_N];
  for (let i = KAMA_N + 1; i < n; i++) {
    let path = 0; for (let j = i - KAMA_N + 1; j <= i; j++) path += Math.abs(c[j] - c[j - 1]);
    const er = path > 0 ? Math.abs(c[i] - c[i - KAMA_N]) / path : 0, sc = (er * (fast - slow) + slow) ** 2;
    kama[i] = kama[i - 1] + sc * (c[i] - kama[i - 1]);
  }
  // Smart Trail
  const trail = new Array(n).fill(NaN), dir = new Array(n).fill(0); { let up = true, line = NaN, ext = NaN;
    for (let i = 14; i < n; i++) { const a = atr[i]; if (!(a > 0)) continue;
      if (!Number.isFinite(line)) { up = true; ext = c[i]; line = ext - TRAIL_ATR * a; }
      else if (up) { ext = Math.max(ext, c[i]); line = Math.max(line, ext - TRAIL_ATR * a); if (c[i] < line) { up = false; ext = c[i]; line = ext + TRAIL_ATR * a; } }
      else { ext = Math.min(ext, c[i]); line = Math.min(line, ext + TRAIL_ATR * a); if (c[i] > line) { up = true; ext = c[i]; line = ext - TRAIL_ATR * a; } }
      trail[i] = line; dir[i] = up ? 1 : -1; } }
  const first = Math.max(KAMA_N + 2, n - show), r2 = v => Math.round(v * 100) / 100;
  const series = (a, from = first) => { const out = []; for (let i = from; i < n; i++) if (Number.isFinite(a[i])) out.push({ d: d[i], v: r2(a[i]) }); return out; };
  const markers = [];
  for (let i = first; i < n; i++) {
    const upTurn = kama[i] > kama[i - 1] && kama[i - 1] <= kama[i - 2], downTurn = kama[i] < kama[i - 1] && kama[i - 1] >= kama[i - 2];
    if (upTurn && c[i] > kama[i] && dir[i] === 1) markers.push({ d: d[i], kind: "CONFIRM_UP" });
    else if (downTurn && c[i] < kama[i] && dir[i] === -1) markers.push({ d: d[i], kind: "CONFIRM_DOWN" });
    if (c[i] < ema[i] - ZONE_ATR * atr[i] && rsi[i] < 30) markers.push({ d: d[i], kind: "BOTTOM" });
    else if (c[i] > ema[i] + ZONE_ATR * atr[i] && rsi[i] > 70) markers.push({ d: d[i], kind: "TOP" });
  }
  const t = n - 1;
  let flipped = 0; while (flipped < t && dir[t - flipped - 1] === dir[t]) flipped++;
  const zone = c[t] < ema[t] - ZONE_ATR * atr[t] ? "OVERSOLD" : c[t] > ema[t] + ZONE_ATR * atr[t] ? "OVERBOUGHT" : "INSIDE";
  return {
    trail: series(trail).map((p, k, a) => ({ ...p, up: dir[d.indexOf(p.d)] === 1 })),
    catcher: series(kama),
    upper: series(ema.map((v, i) => v + ZONE_ATR * atr[i])),
    lower: series(ema.map((v, i) => v - ZONE_ATR * atr[i])),
    markers,
    last: { close: r2(c[t]), trail: Number.isFinite(trail[t]) ? r2(trail[t]) : null, catcher: r2(kama[t]), atr: r2(atr[t]) },
    state: { trail: dir[t] === 1 ? "UP" : "DOWN", trail_days: flipped + 1, catcher: kama[t] > kama[t - 1] ? "UP" : "DOWN", zone },
  };
}

// The Trend toolkit scanner's long signal: the Catcher turned up on one of the last `maxAge + 1` completed bars while the close is above it and the
// Smart Trail is up, and it still is. Returns { as_of, age, close, trail, catcher, atr } or null.
function toolkitSignal(rows, maxAge = 2) {
  const o = signalOverlays(rows, maxAge + 3);
  if (!o || !o.last || !(o.last.trail > 0) || o.state.trail !== "UP" || o.state.catcher !== "UP") return null;
  const dates = rows.map(r => String(r.date).slice(0, 10));
  let hit = null;
  for (const m of o.markers) if (m.kind === "CONFIRM_UP") { const age = dates.length - 1 - dates.indexOf(m.d); if (age >= 0 && age <= maxAge && (hit === null || age < hit)) hit = age; }
  if (hit === null || !(o.last.close > o.last.catcher) || !(o.last.close > o.last.trail)) return null;
  return { as_of: dates[dates.length - 1 - hit], age: hit, close: o.last.close, trail: o.last.trail, catcher: o.last.catcher, atr: o.last.atr };
}
