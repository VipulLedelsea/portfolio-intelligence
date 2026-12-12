// CPU profile of one US scan's compute (no network): builds a snapshot for every stock from the research bars (about a year of daily and a month of hourly,
// what the scan fetches), then the scanners and the ranking, and prints the wall time of each stage. A Cloudflare Worker is limited by CPU time, so this
// shows where a scan spends it.   node scripts/profile-scan.mjs [stocks=500]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { snapshotFromPayload, scoreCandidate, buildToolkitScan, buildIntradayScan, buildContrarianScan, buildPatternScan, buildRanking, applyPriceFloor, MARKETS };`).toString("base64"));
const dir = fileURLToPath(new URL("../research/pattern-backtest/", import.meta.url));
const daily = JSON.parse(readFileSync(dir + "bars_long.json", "utf8")), hourly = JSON.parse(readFileSync(dir + "bars_1h.json", "utf8"));
const N = +(process.argv[2] || 500), syms = Object.keys(hourly).filter(s => daily[s] && s !== "SPY").slice(0, N);
// shift the old bars so the last one is today, in Robinhood's historicals shape
const DAY = 86400000, now = Date.now();
const dBars = rows => rows.slice(-252).map((r, i, a) => ({ begins_at: new Date(now - (a.length - 1 - i) * DAY).toISOString().slice(0, 10) + "T00:00:00Z", open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0 }));
const hBars = rows => rows.slice(-150).map((r, i, a) => ({ begins_at: new Date(now - (a.length - 1 - i) * 3600000).toISOString(), open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0 }));
const time = (label, fn, reps = 1) => { const t0 = performance.now(); let out; for (let i = 0; i < reps; i++) out = fn(); const ms = performance.now() - t0; console.log(label.padEnd(34), (ms / reps).toFixed(0).padStart(6), "ms"); return out; };

const snaps = new Map(), meta = new Map(), per = {};
time(`snapshots for ${syms.length} stocks`, () => { for (const s of syms) {
  try { const snap = rt.snapshotFromPayload(s, { historicals: dBars(daily[s]) }, { historicals: hBars(hourly[s]) }, { last_trade_price: String(daily[s].at(-1)[4]) }, rt.MARKETS.US); snaps.set(s, snap); meta.set(s, { symbol: s, company: s, sector: "X" }); } catch (e) { per[e.message.slice(0, 50)] = (per[e.message.slice(0, 50)] || 0) + 1; } } });
console.log("built", snaps.size, "snapshots", Object.keys(per).length ? JSON.stringify(per) : "");
time("applyPriceFloor", () => rt.applyPriceFloor(snaps, "US"));
console.log("after the price and volume floors:", snaps.size, "stocks");
const cands = time("scoreCandidate (all)", () => [...snaps.entries()].map(([s, x]) => rt.scoreCandidate(x, meta.get(s))));
const toolkit = time("buildToolkitScan", () => rt.buildToolkitScan(snaps, meta));
const intraday = time("buildIntradayScan", () => rt.buildIntradayScan(snaps, meta));
const contra = time("buildContrarianScan", () => rt.buildContrarianScan(snaps, snaps.values().next().value, meta));
const pattern = time("buildPatternScan", () => rt.buildPatternScan(snaps, meta));
time("buildRanking", () => rt.buildRanking({ candidates: cands.filter(c => c.entry_eligible), toolkitScan: toolkit, intradayScan: intraday, contrarianScan: contra, patternScan: pattern, snapshots: snaps, trend: { trend_state: "MIXED" }, marketId: "US", learnedRules: [], spy: null }));
