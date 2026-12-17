// Checks the information-only "early start" label: the fast 4-hour trend line (7, 2) turned the idea's way within the last 6 bars, before (early) or alongside (confirmed) the standard line.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { earlyStartReading, calculateSupertrend };`).toString("base64"));
const snap = (fast, fastAgo, slow, slowAgo) => ({ fast_supertrend: { direction: fast, bars_since_flip: fastAgo }, supertrend: { direction: slow, bars_since_flip: slowAgo } });
let r = rt.earlyStartReading(snap("LONG", 2, "SHORT", 9), "LONG");
assert.equal(r.state, "early"); assert.equal(r.bars, 2); assert.match(r.chip, /^Early start · fast 4H line up 2 bars ago$/); assert.match(r.text, /standard line has not yet/);
r = rt.earlyStartReading(snap("SHORT", 0, "LONG", 12), "SHORT"); assert.equal(r.state, "early"); assert.match(r.chip, /fast 4H line down this bar/);
r = rt.earlyStartReading(snap("LONG", 3, "LONG", 1), "LONG"); assert.equal(r.state, "confirmed"); assert.equal(r.chip, null);
assert.equal(rt.earlyStartReading(snap("LONG", 7, "SHORT", 9), "LONG"), null, "older than 6 bars is not an early start");
assert.equal(rt.earlyStartReading(snap("LONG", 2, "LONG", 20), "LONG"), null, "both turned long ago");
assert.equal(rt.earlyStartReading(snap("SHORT", 2, "SHORT", 3), "LONG"), null, "fast line against the idea");
assert.equal(rt.earlyStartReading(null, "LONG"), null); assert.equal(rt.earlyStartReading({ supertrend: { direction: "LONG" } }, "LONG"), null, "no fast line, no label");
// the faster line really turns sooner than the standard one on a V-shaped price path, and works on a copy of the rows
const rows = []; let p = 120; for (let i = 0; i < 60; i++) { p *= i < 30 ? 0.992 : 1.012; rows.push({ date: new Date(Date.UTC(2026, 0, 1, i * 4)).toISOString(), open: p, high: p * 1.004, low: p * 0.996, close: p }); }
const copy = rows.map(x => ({ ...x })), fast = rt.calculateSupertrend(copy, 7, 2, "4h"), slow = rt.calculateSupertrend(rows, 10, 3, "4h");
assert.equal(fast.direction, "LONG"); assert.equal(slow.direction, "LONG"); assert.ok(fast.bars_since_flip >= slow.bars_since_flip, "the fast line turned up no later than the standard one");
console.log("early start checks passed");
