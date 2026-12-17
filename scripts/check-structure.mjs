// Checks price-action structure (worker/luxsmc.js, LuxAlgo-derived swings/BOS/CHoCH, and worker/structure.js) on made-up bars: swings, HH/HL, BOS, CHoCH, breakouts and the verdict for a long and a short.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const src = readFileSync(fileURLToPath(new URL("../worker/luxsmc.js", import.meta.url)), "utf8") + "\n" + readFileSync(fileURLToPath(new URL("../worker/structure.js", import.meta.url)), "utf8");
const { priceStructure, structureVerdict, structureScan, luxStructureScan } = new Function(`${src};return { priceStructure, structureVerdict, structureScan, luxStructureScan };`)();
const bars = (closes, vol = 1e6) => closes.map((c, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), open: c, high: c * 1.004, low: c * 0.996, close: c, volume: vol }));
// zig-zag: legs of `leg` bars alternately up (`up` % a bar) and down (`down` % a bar)
const zig = (start, legs, leg, up, down) => { const out = [start]; let p = start; for (let k = 0; k < legs; k++) for (let j = 0; j < leg; j++) { p *= 1 + (k % 2 === 0 ? up : -down) / 100; out.push(p); } return out; };

assert.equal(priceStructure(bars(zig(100, 2, 10, 1, 1).slice(0, 30))), null, "too few bars gives null");
const rising = priceStructure(bars(zig(100, 16, 10, 1.2, 0.6)));
assert.equal(rising.state.trend, "UP"); assert.equal(rising.state.sequence, "HH+HL");
assert.ok(rising.swings.some(s => s.label === "HH") && rising.swings.some(s => s.label === "HL"), "swings carry HH and HL labels");
assert.ok(rising.events.length && rising.events.every(e => e.kind === "BOS_UP" || e.kind === "CHOCH_UP"), "an uptrend breaks swing highs only");
const v = structureVerdict(rising, "LONG"); assert.equal(v.reading, "for"); assert.ok(v.stop_ref > 0 && v.stop_ref < rising.state.close, "the long's stop reference is the swing low under price");
assert.equal(structureVerdict(rising, "SHORT").reading, "against", "an uptrend is against a short");
const falling = priceStructure(bars(zig(200, 16, 10, 0.6, 1.2)));
assert.equal(falling.state.trend, "DOWN"); assert.equal(falling.state.sequence, "LH+LL");
assert.equal(structureVerdict(falling, "SHORT").reading, "for"); assert.equal(structureVerdict(falling, "LONG").reading, "against");
{ const c = bars(zig(100, 8, 10, 1.2, 0.6)), S = structureScan(c.map(b => b.high), c.map(b => b.low), c.map(b => b.close), null);
  assert.ok(S.swings.length > 3); for (const s of S.swings) assert.equal(s.conf, s.i + 5, "a swing is confirmed five bars after it forms (no look-ahead)"); }
// CHoCH: an uptrend, then a hard drop through the last swing low flips the structure
const up = zig(100, 14, 10, 1.2, 0.6), last = up[up.length - 1];
const turn = priceStructure(bars([...up, ...Array.from({ length: 10 }, (_, i) => last * (1 - 0.03 * (i + 1)))]));
assert.ok(turn.events.some(e => e.kind === "CHOCH_DOWN"), "the first close under the last swing low against an uptrend is a change of character");
assert.equal(turn.state.trend, "DOWN"); assert.equal(structureVerdict(turn, "LONG").reading, "against");
// 20-day breakout
const flat = Array.from({ length: 100 }, (_, i) => 100 + Math.sin(i / 3) * 1.5);
const bo = bars([...flat, 106]); bo[bo.length - 1].volume = 3e6;
const b = priceStructure(bo);
assert.ok(b.breakout && b.breakout.dir === "UP" && b.breakout.age === 0 && b.breakout.volume === true, "a first close above the 20-day high on heavy volume is a breakout");
assert.equal(priceStructure(bars([...flat, 106, 106.5, 107])).breakout.age, 2, "the breakout is dated to its first close");
assert.equal(priceStructure(bars(flat)).breakout, null, "no breakout inside the range");
console.log("structure checks passed");
