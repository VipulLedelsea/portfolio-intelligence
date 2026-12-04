// Checks our own chart overlays (worker/overlays.js) on made-up bars, and the contrarian bottom scan's rules and market gate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const read = name => readFileSync(fileURLToPath(new URL(`../worker/${name}`, import.meta.url)), "utf8");
const overlay = new Function(`${read("overlays.js")};return signalOverlays;`)();
const bars = closes => closes.map((c, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), open: c, high: c * 1.006, low: c * 0.994, close: c }));
const ramp = (from, to, n) => Array.from({ length: n }, (_, i) => from + (to - from) * (i + 1) / n);

assert.equal(overlay(bars(ramp(100, 110, 30))), null, "too few bars gives null");
const up = overlay(bars(ramp(100, 160, 150)));
assert.equal(up.state.trail, "UP"); assert.equal(up.state.catcher, "UP"); assert.equal(up.state.zone, "INSIDE");
assert.equal(up.trail.length, 60, "each line covers the last 60 bars"); assert.equal(up.catcher.length, 60); assert.equal(up.upper.length, 60);
assert.ok(up.trail.every(p => p.v < 160 && p.up === true), "the trail sits under a rising price");
assert.ok(up.upper.every((p, i) => p.v > up.lower[i].v), "the upper zone is above the lower zone");
// a sharp 25% drop in the last 6 bars after an uptrend: the close is under the lower zone, oversold, and the trail has flipped down
const drop = overlay(bars([...ramp(100, 140, 120), ...ramp(140, 105, 6)]));
assert.equal(drop.state.zone, "OVERSOLD"); assert.equal(drop.state.trail, "DOWN");
assert.ok(drop.markers.some(m => m.kind === "BOTTOM"), "a stretched, oversold close is marked as a bottom");

// contrarian scan
const source = read("runtime.js").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { scoreContrarian, buildContrarianScan };`).toString("base64"));
const snap = (symbol, over = {}) => ({ symbol, price: 90, atr_14: 3, currency_symbol: "$", price_decimals: 2,
  dip: { close: 90, sma_5: 100, sma_200: 80, ema_20: 100, rsi2: 3, rsi14: 25, return_3d_pct: -6, as_of: "2026-12-01", ...over } });
const hit = rt.scoreContrarian(snap("AAA"), { company: "A Corp", sector: "Tech" });
assert.ok(hit, "close 3.3 ATR under the 20-day average, RSI14 25, RSI2 3 and above the 200-day average is a pick");
assert.ok(hit.stop_price < hit.signal_close && hit.signal_close < hit.target_1 && hit.target_1 < hit.target_2, "levels are ordered stop < close < target 1 < target 2");
assert.ok(Math.abs((hit.signal_close - hit.stop_price) / 3 - 1.5) < 0.01 && Math.abs((hit.target_1 - hit.signal_close) / 3 - 3) < 0.01, "stop is 1.5 ATR and target 1 is 3 ATR");
assert.equal(rt.scoreContrarian(snap("B", { sma_200: 95 })), null, "below the 200-day average is not a pick");
assert.equal(rt.scoreContrarian(snap("C", { rsi14: 40 })), null, "RSI14 over 30 is not a pick");
assert.equal(rt.scoreContrarian(snap("D", { rsi2: 8 })), null, "RSI2 over 5 is not a pick");
assert.equal(rt.scoreContrarian(snap("E", { ema_20: 95 })), null, "less than 2.5 ATR under the average is not a pick");
const universe = new Map(Array.from({ length: 60 }, (_, i) => [`S${i}`, snap(`S${i}`, i < 3 ? {} : { rsi14: 55, rsi2: 50, close: 100 })]));
const meta = new Map();
const stressed = rt.buildContrarianScan(universe, { return_5d_pct: -2.1 }, meta);
assert.equal(stressed.gate.open, true); assert.equal(stressed.candidates.length, 3); assert.equal(stressed.bottom_count, 3);
const calm = rt.buildContrarianScan(universe, { return_5d_pct: -0.4 }, meta);
assert.equal(calm.gate.open, false, "SPY down only 0.4% keeps the gate closed"); assert.equal(calm.candidates.length, 0); assert.equal(calm.bottom_count, 3);
assert.equal(rt.buildContrarianScan(new Map([["A", snap("A")]]), { return_5d_pct: -3 }, meta).available, false, "too few stocks is unavailable");
console.log("overlay and contrarian checks passed");
