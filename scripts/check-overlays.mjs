// Checks our own chart overlays (worker/overlays.js) on made-up bars, and the contrarian bottom scan's rules and market gate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const read = name => readFileSync(fileURLToPath(new URL(`../worker/${name}`, import.meta.url)), "utf8");
const overlay = new Function(`${read("overlays.js")};return signalOverlays;`)();
const toolkit = new Function(`${read("overlays.js")};return toolkitSignal;`)();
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

// toolkit signal: an uptrend with a shallow 4-bar dip, then a turn back up (the Catcher turns while the Smart Trail is still up) gives a fresh long that ages out
const dipSeries = bars([...ramp(100, 130, 90), ...ramp(130, 127, 4), ...ramp(127, 136, 6)]);
const seenAt = []; for (let cut = 95; cut <= dipSeries.length; cut++) { const r = toolkit(dipSeries.slice(0, cut)); if (r) seenAt.push({ cut, ...r }); }
assert.ok(seenAt.length >= 1 && seenAt[0].age === 0, "a turn up inside an uptrend gives a toolkit long on the day it happens");
assert.ok(seenAt.every(r => r.close > r.trail && r.close > r.catcher && r.atr > 0 && r.age <= 2), "the close is above the Catcher and the trail, and the signal is at most 3 bars old");
assert.equal(toolkit(dipSeries), null, "the signal ages out after three bars");
assert.equal(toolkit(bars(ramp(100, 110, 30))), null, "too few bars gives null");
assert.equal(toolkit(bars([...ramp(100, 140, 120), ...ramp(140, 105, 10)])), null, "a falling stock gives no long");
// contrarian scan
const source = read("runtime.js").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { scoreContrarian, buildContrarianScan, scoreToolkit, buildToolkitScan };`).toString("base64"));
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
// toolkit scan levels and ranking
const tk = (symbol, over = {}) => ({ symbol, price: 112, atr_14: 2, daily_adx: { value: 28 }, dip: { close: 110, sma_200: 100 }, toolkit: { as_of: "2026-12-03", age: 0, close: 110, trail: 104, catcher: 108.5, atr: 2, ...over } });
const pick = rt.scoreToolkit(tk("TKA"), { company: "Tk Corp", sector: "Tech" });
assert.ok(pick && pick.stop_price < pick.signal_close && pick.signal_close < pick.target_1 && pick.target_1 < pick.target_2, "toolkit levels are ordered");
assert.equal(pick.stop_price, 104, "the stop is the Smart Trail when it is 1 to 3 ATR under the close");
assert.equal(pick.target_1, 116, "target 1 is 1R"); assert.equal(pick.target_2, 122, "target 2 is 2R");
assert.equal(rt.scoreToolkit(tk("TKB", { trail: 109.5 })).stop_price, 108, "a very close trail is widened to 1 ATR");
assert.equal(rt.scoreToolkit(tk("TKC", { trail: 90 })).stop_price, 104, "a far trail is capped at 3 ATR");
assert.equal(rt.scoreToolkit({ ...tk("TKD"), toolkit: null }), null);
const many = new Map(Array.from({ length: 60 }, (_, i) => [`T${i}`, i < 4 ? tk(`T${i}`) : { ...tk(`T${i}`), toolkit: null }]));
const tscan = rt.buildToolkitScan(many, new Map());
assert.equal(tscan.available, true); assert.equal(tscan.long_count, 4); assert.equal(tscan.candidates.length, 4);
assert.equal(rt.buildToolkitScan(new Map([["A", tk("A")]]), new Map()).available, false);
console.log("overlay, toolkit and contrarian checks passed");
