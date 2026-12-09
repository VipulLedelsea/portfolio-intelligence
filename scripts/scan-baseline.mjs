// Scan equality and CPU harness: builds a US scan offline from the research bars with a frozen clock and writes every output (snapshots, scanner lists, ranking) to a file,
// or compares a run with a saved one. Used to prove that a performance change loses no signal: the saved run from the old code and the run from the new code must match exactly.
//   node scripts/scan-baseline.mjs save <out.json> [runtime.js]      build a scan from the runtime file (default worker/runtime.js) and save its outputs
//   node scripts/scan-baseline.mjs compare <a.json> <b.json>         list every difference between two saved runs
//   node scripts/scan-baseline.mjs time [runtime.js]                 time the snapshot step and the scanners (median of 5, ms)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const [, , mode, a, b] = process.argv;
const root = fileURLToPath(new URL("../", import.meta.url));
const OFF = +(process.env.OFFSET_DAYS || 0);   // step the bars back this many trading days, so the same code is checked on many different market states
const FROZEN = Date.parse("2026-12-09T19:10:00Z");          // a Wednesday, 2:10 pm New York: market open, day bars not yet closed
const realNow = Date.now; Date.now = () => FROZEN;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [FROZEN])); } static now() { return FROZEN; } };

if (mode === "compare") {
  const x = JSON.parse(readFileSync(a, "utf8")), y = JSON.parse(readFileSync(b, "utf8")), diffs = [];
  const walk = (p, u, v) => {
    if (diffs.length > 40) return;
    if (typeof u !== typeof v || (u === null) !== (v === null)) { diffs.push(`${p}: ${JSON.stringify(u)?.slice(0, 60)} vs ${JSON.stringify(v)?.slice(0, 60)}`); return; }
    if (u && typeof u === "object") { for (const k of new Set([...Object.keys(u), ...Object.keys(v)])) walk(`${p}.${k}`, u[k], v[k]); return; }
    if (u !== v) diffs.push(`${p}: ${u} vs ${v}`);
  };
  walk("", x, y);
  console.log(diffs.length ? `${diffs.length}${diffs.length > 40 ? "+" : ""} differences:\n${diffs.join("\n")}` : "IDENTICAL");
  process.exit(diffs.length ? 1 : 0);
}

const file = (mode === "save" ? process.argv[4] : a) || (root + "worker/runtime.js");
const source = readFileSync(file, "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { snapshotFromPayload, scoreCandidate, buildToolkitScan, buildIntradayScan, buildContrarianScan, buildPatternScan, buildRanking, applyPriceFloor, MARKETS };`).toString("base64"));
const dir = root + "research/pattern-backtest/";
const daily = JSON.parse(readFileSync(dir + "bars_long.json", "utf8")), hourly = JSON.parse(readFileSync(dir + "bars_1h.json", "utf8"));
const syms = Object.keys(hourly).filter(s => daily[s] && s !== "SPY").slice(0, 500);
// Robinhood-shaped payloads: daily bars end the last finished session (yesterday), hourly bars end at the last finished hour.
const DAY = 86400000, lastDay = new RealDate(FROZEN - DAY).toISOString().slice(0, 10);
const dayRows = s => daily[s].slice(-252 - OFF, OFF ? -OFF : undefined).map((r, i, arr) => ({ begins_at: new RealDate(Date.parse(lastDay + "T00:00:00Z") - (arr.length - 1 - i) * DAY).toISOString().slice(0, 10) + "T00:00:00Z", open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0 }));
const hourRows = s => hourly[s].slice(-150 - OFF * 7, OFF ? -OFF * 7 : undefined).map((r, i, arr) => ({ begins_at: new RealDate(FROZEN - 70 * 60000 - (arr.length - 1 - i) * 3600000).toISOString(), open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0 }));
const payloads = syms.map(s => [s, { historicals: dayRows(s) }, { historicals: hourRows(s) }, { last_trade_price: String(daily[s].at(-1 - OFF)[4]) }]);
const meta = new Map(syms.map(s => [s, { symbol: s, company: s, sector: "X" }]));

const build = () => { const snaps = new Map(); for (const [s, d, h, q] of payloads) { try { snaps.set(s, rt.snapshotFromPayload(s, d, h, q, rt.MARKETS.US)); } catch { /* skipped like the scan does */ } } return snaps; };
const scanOf = snaps => {
  rt.applyPriceFloor(snaps, "US");
  const candidates = [...snaps.entries()].map(([s, x]) => rt.scoreCandidate(x, meta.get(s)));
  const toolkitScan = rt.buildToolkitScan(snaps, meta), intradayScan = rt.buildIntradayScan(snaps, meta), patternScan = rt.buildPatternScan(snaps, meta);
  const contrarianScan = rt.buildContrarianScan(snaps, snaps.values().next().value, meta);
  const ranking = rt.buildRanking({ candidates: candidates.filter(c => c.entry_eligible), toolkitScan, intradayScan, contrarianScan, patternScan, snapshots: snaps, trend: { trend_state: "MIXED" }, marketId: "US", learnedRules: [], spy: null });
  return { candidates, toolkitScan, intradayScan, contrarianScan, patternScan, ranking };
};

if (mode === "save") {
  const snaps = build();
  const plain = new Map([...snaps].map(([k, v]) => [k, { ...v, hourlyBars: undefined }]));
  const snapshots = Object.fromEntries(plain);
  const out = scanOf(snaps);
  writeFileSync(a, JSON.stringify({ count: snaps.size, snapshots, ...out }));
  console.log(`saved ${snaps.size} snapshots, ${out.candidates.filter(c => c.entry_eligible).length} eligible, ${out.intradayScan.candidates?.length} intraday, ${out.ranking.items.length} ranked to ${a}`);
} else if (mode === "time") {
  const times = { snapshots: [], scan: [] };
  for (let i = 0; i < 6; i++) { let t0 = performance.now(); const snaps = build(); const t1 = performance.now(); scanOf(snaps); const t2 = performance.now(); if (i) { times.snapshots.push(t1 - t0); times.scan.push(t2 - t1); } }
  const med = x => x.sort((p, q) => p - q)[x.length >> 1];
  console.log(`${file.split("/").slice(-2).join("/")}: snapshots ${med(times.snapshots).toFixed(0)} ms, scanners and ranking ${med(times.scan).toFixed(0)} ms (500 stocks, median of 5)`);
} else { console.log("usage: save <out.json> [runtime.js] | compare <a.json> <b.json> | time [runtime.js]"); }
