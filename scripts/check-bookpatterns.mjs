// Checks the book-pattern reader (worker/bookpatterns.js) on made-up bars: a bull flag that just broke out is found on the 4H frame and only there, a straight line gives nothing, and too few bars give null.
import { readFile } from "node:fs/promises";
const { bookPatternReading } = new Function(`${await readFile(new URL("../worker/bookpatterns.js", import.meta.url), "utf8")};return { bookPatternReading };`)();
const bars = (closes, quietFrom = Infinity) => closes.map((c, i) => { const w = i >= quietFrom ? 0.001 : 0.006; return { date: new Date(Date.UTC(2026, 0, 1, 14 + (i % 6), 0) + Math.floor(i / 6) * 864e5).toISOString(), open: c, high: c * (1 + w), low: c * (1 - w), close: c }; });
const ramp = (from, to, n) => Array.from({ length: n }, (_, i) => from + (to - from) * (i + 1) / n);
const fail = message => { console.error("book pattern check failed: " + message); process.exit(1); };
if (bookPatternReading(bars(ramp(100, 110, 30)), "4H") !== null) fail("too few bars should give null");
if (bookPatternReading(bars(ramp(100, 130, 120)), "4H") !== null) fail("a straight line is not a pattern");
if (bookPatternReading(bars(ramp(100, 110, 100)), "Nope") !== null) fail("an unknown time frame gives null");
// Quiet base, a 35% pole in 10 bars, a shallow quiet 8-bar pause, then a close over the flag high (the last bar).
const flag = [...ramp(100, 100.5, 70), ...ramp(100.5, 135, 10), ...ramp(135, 131, 4), ...ramp(131, 133, 4), 137];
const rows = bars(flag, 80), f = bookPatternReading(rows, "4H") || [];
const hit = f.find(p => p.name === "Bull flag");
if (!hit) fail("bull flag not found on 4H: " + JSON.stringify(f.map(p => p.name)));
if (hit.bias !== "bullish" || hit.timeframe !== "4H" || hit.bars_ago !== 0 || !(hit.stop < hit.signal_price && hit.target > hit.signal_price)) fail("bad bull flag fields: " + JSON.stringify(hit));
if ((bookPatternReading(rows, "15m") || []).some(p => p.name === "Bull flag")) fail("the bull flag belongs to the 4H frame only");
if ((bookPatternReading(rows, "1H") || []).some(p => p.name === "Bull flag")) fail("the bull flag belongs to the 4H frame only (1H)");
console.log("book pattern checks passed");
