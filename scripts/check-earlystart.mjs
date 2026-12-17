// Checks the information-only "early start" label: the fast 4-hour trend line (7, 2) turned the idea's way within the last 6 bars, before (early) or alongside (confirmed) the standard line.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { earlyStartReading, calculateSupertrend, buildEarlyStartScan };`).toString("base64"));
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
// the watch-list: only stocks where the fast line turned and the standard line has not; daily-aligned first, then the freshest turn
const mk = (symbol, fast, fastAgo, slow, slowAgo, daily, adx = 25) => ({ symbol, price: 50, atr_14: 1, currency_symbol: "$", price_decimals: 2, daily_adx: { value: adx }, daily_supertrend: { direction: daily }, ...snap(fast, fastAgo, slow, slowAgo) });
const map = new Map(); const meta = new Map();
for (let i = 0; i < 60; i++) map.set(`F${i}`, mk(`F${i}`, "LONG", 30, "LONG", 30, "LONG"));
map.set("A", mk("A", "LONG", 4, "SHORT", 9, "SHORT")); map.set("B", mk("B", "LONG", 3, "SHORT", 9, "LONG")); map.set("C", mk("C", "SHORT", 1, "LONG", 9, "SHORT", 30)); map.set("D", mk("D", "LONG", 1, "LONG", 2, "LONG")); map.set("E", mk("E", "LONG", 9, "SHORT", 9, "LONG"));
meta.set("B", { company: "Bee Inc", sector: "Tech" });
const scan = rt.buildEarlyStartScan(map, meta);
assert.equal(scan.available, true); assert.equal(scan.scanned, 65);
assert.deepEqual(scan.candidates.map(c => c.symbol), ["C", "B", "A"], "aligned first (C fresher than B), then the unaligned one; confirmed (D) and stale (E) excluded");
assert.equal(scan.long_count, 2); assert.equal(scan.short_count, 1); assert.equal(scan.aligned_count, 2);
assert.equal(scan.candidates[1].company, "Bee Inc"); assert.equal(scan.candidates[0].direction, "SHORT"); assert.equal(scan.candidates[0].atr_14_pct, 2);
assert.equal(rt.buildEarlyStartScan(new Map([["A", map.get("A")]]), meta).available, false, "too few stocks scanned");
console.log("early start checks passed");
