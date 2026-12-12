// CPU cost of one whole US scan (discover plus storing its payload), offline: the data feed is faked with the research bars in Robinhood's format, so what is measured is the
// Worker's own work: reading the responses, building 500 snapshots, the scanners, the ranking and the JSON of the result. Prints process CPU milliseconds (median of 5 runs).
//   node scripts/scan-cpu.mjs [runtime.js]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const file = process.argv[2] || root + "worker/runtime.js";
const source = readFileSync(file, "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { discover, MARKETS };`).toString("base64"));
const dir = root + "research/pattern-backtest/";
const daily = JSON.parse(readFileSync(dir + "bars_long.json", "utf8")), hourly = JSON.parse(readFileSync(dir + "bars_1h.json", "utf8"));
const syms = Object.keys(hourly).filter(s => daily[s]).slice(0, 503);
const now = Date.now(), DAY = 86400000;
const lastDay = Date.parse(new Date(now - DAY).toISOString().slice(0, 10) + "T00:00:00Z");
const dayRows = s => daily[s].slice(-252).map((r, i, a) => ({ begins_at: new Date(lastDay - (a.length - 1 - i) * DAY).toISOString().slice(0, 10) + "T00:00:00Z", open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0, session: "reg", interpolated: false }));
const hourRows = s => hourly[s].slice(-150).map((r, i, a) => ({ begins_at: new Date(now - 70 * 60000 - (a.length - 1 - i) * 3600000).toISOString(), open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0, session: "reg", interpolated: false }));
const DAYS = new Map(syms.map(s => [s, dayRows(s)])), HOURS = new Map(syms.map(s => [s, hourRows(s)]));
const csv = ["Symbol,Security,GICS Sector", ...syms.map(s => `${s},${s} Inc,Information Technology`)].join("\n");
let calls = 0;
globalThis.fetch = async input => {
  const url = new URL(String(input)); calls++;
  if (url.hostname === "raw.githubusercontent.com") return new Response(csv, { status: 200 });
  if (url.hostname === "api.robinhood.com") {
    const symbols = url.searchParams.get("symbols").split(","), isHistory = url.pathname.includes("historicals");
    if (!isHistory) return new Response(JSON.stringify({ results: symbols.map(symbol => ({ symbol, last_trade_price: String(daily[symbol]?.at(-1)?.[4] ?? 100), adjusted_previous_close: String(daily[symbol]?.at(-2)?.[4] ?? 100) })) }), { status: 200 });
    const isDay = url.searchParams.get("interval") === "day", span = url.searchParams.get("span");
    const rows = s => isDay ? (span === "5year" ? daily[s].slice(-1260).map(r => ({ begins_at: r[0] + "T00:00:00Z", open_price: String(r[1]), high_price: String(r[2]), low_price: String(r[3]), close_price: String(r[4]), volume: r[5] || 0 })) : DAYS.get(s)) : HOURS.get(s);
    return new Response(JSON.stringify({ results: symbols.filter(s => daily[s]).map(symbol => ({ symbol, historicals: rows(symbol) })) }), { status: 200 });
  }
  return new Response("{}", { status: 404 });
};
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const runs = [];
for (let i = 0; i < 6; i++) {
  calls = 0; const c0 = cpu();
  const payload = await rt.discover(rt.MARKETS.US, {}, null);
  const c1 = cpu(); const json = JSON.stringify(payload); const c2 = cpu();
  if (i) runs.push({ discover: c1 - c0, stringify: c2 - c1, calls, kb: json.length / 1024, ok: payload.successful, ranked: payload.ranking?.items?.length, intraday: payload.intraday_scan?.candidates?.length });
}
const med = k => runs.map(r => r[k]).sort((a, b) => a - b)[2];
console.log(`${file.split("/").slice(-2).join("/")}: discover ${med("discover").toFixed(0)} ms CPU + JSON ${med("stringify").toFixed(0)} ms = ${(med("discover") + med("stringify")).toFixed(0)} ms | ${runs[0].calls} requests, ${runs[0].kb.toFixed(0)} KB payload, ${runs[0].ok} stocks scanned, ${runs[0].ranked} ranked, ${runs[0].intraday} intraday`);
