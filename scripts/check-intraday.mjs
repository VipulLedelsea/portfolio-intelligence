// Checks the 4-hour idea / 1-hour entry scanner: the buy limit sits at the hourly 20-EMA, waits 8 hourly bars, fills only on a trade-through (or an open under it),
// the stop is 2 hourly ATRs under the entry with targets at +1R and +2R, a closed trade drops out, and the ranking carries it as its own INTRADAY strategy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8").replace(/^export default \{/m, "const __default = {");
const structureSource = readFileSync(fileURLToPath(new URL("../worker/structure.js", import.meta.url)), "utf8");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${structureSource}\n${source}\nexport { buildIntraday15Scan, intradayVolumeProfile, intradayStructureRead, aggregate15MinuteBars, INTRADAY_15M, intradayInputs, scoreIntraday, buildIntradayScan, buildRanking, RANK_EVIDENCE, applyPriceFloor, MIN_STOCK_PRICE_USD, MIN_AVG_VOLUME_SHARES };`).toString("base64"));

const HOUR = 3600 * 1000, START = Math.floor(Date.now() / HOUR) * HOUR - 52 * HOUR;   // recent, so the ranking does not call the signal stale
const bar = (i, o, h, l, c) => ({ date: new Date(START + i * HOUR).toISOString(), open: o, high: h, low: l, close: c });
// 50 rising hourly bars (range 1.0 around the close), the 4-hour bar closes after bar 49.
const base = () => Array.from({ length: 50 }, (_, i) => { const c = 100 + i * 0.3; return bar(i, c - 0.1, c + 0.5, c - 0.5, c); });
const st = { direction: "LONG", signal_confirmed_at: new Date(START + 50 * HOUR).toISOString() };
const rows0 = base();
const k = 2 / 21; let ema = rows0[0].close; for (let i = 1; i < 50; i++) ema = rows0[i].close * k + ema * (1 - k);
const lim = Math.round(ema * 10000) / 10000;
const above = i => bar(i, 115.5, 116.2, 115.4, 116);

// 1) nothing after the signal yet: waiting, limit at the EMA, 8 bars left
let r = rt.intradayInputs(rows0, st);
assert.equal(r.status, "WAITING"); assert.equal(r.limit, lim); assert.equal(r.bars_left, 8);
assert.ok(r.atr > 0.9 && r.atr < 1.2, "ATR near the 1.0 bar range");
assert.equal(r.entry, lim);
assert.ok(Math.abs((r.entry - r.stop) - 2 * r.atr) < 0.001, "stop is 2 hourly ATRs under the entry");
assert.ok(Math.abs((r.target_1 - r.entry) - (r.entry - r.stop)) < 0.001 && Math.abs((r.target_2 - r.entry) - 2 * (r.entry - r.stop)) < 0.001, "targets at 1R and 2R");

// 2) three bars that stay above the limit: still waiting, 5 left
r = rt.intradayInputs([...rows0, above(50), above(51), above(52)], st);
assert.equal(r.status, "WAITING"); assert.equal(r.bars_left, 5);

// 3) a low that does not trade through the limit (0.03%) does not fill; one that does, fills at the limit
r = rt.intradayInputs([...rows0, bar(50, 115.5, 116, lim * (1 - 0.0001), 115.8)], st);
assert.equal(r.status, "WAITING", "touching is not enough");
r = rt.intradayInputs([...rows0, bar(50, 115.5, 116, lim * (1 - 0.001), 115.8)], st);
assert.equal(r.status, "FILLED"); assert.equal(r.entry, lim); assert.ok(r.fill_at);

// 4) an open under the limit fills at the open
r = rt.intradayInputs([...rows0, bar(50, lim - 0.4, lim + 0.2, lim - 0.6, lim)], st);
assert.equal(r.status, "FILLED"); assert.equal(r.entry, Math.round((lim - 0.4) * 10000) / 10000);

// 5) eight bars without a fill: the order expired
assert.equal(rt.intradayInputs([...rows0, ...Array.from({ length: 8 }, (_, i) => above(50 + i))], st), null);

// 6) filled, then the stop is reached: the trade is over; filled, then target 1: over; filled and still open: FILLED
const filled = bar(50, 115.5, 116, lim * (1 - 0.001), 115.8), f0 = rt.intradayInputs([...rows0, filled], st);
assert.ok(Math.abs((f0.target_3 - f0.entry) - 3 * (f0.entry - f0.stop)) < 0.01 && Math.abs((f0.target_2 - f0.entry) - 2 * (f0.entry - f0.stop)) < 0.01, "targets sit at 1R, 2R and 3R (1:3)");
assert.equal(rt.intradayInputs([...rows0, filled, bar(51, 115, 115.2, f0.stop - 0.1, 115)], st), null, "stop hit");
assert.equal(rt.intradayInputs([...rows0, filled, bar(51, 116, f0.target_1 + 0.1, 115.9, 116.2)], st), null, "target 1 hit");
assert.equal(rt.intradayInputs([...rows0, filled, bar(51, f0.entry + 0.3, f0.entry + 0.6, f0.entry - 0.2, f0.entry + 0.4)], st).status, "FILLED");

// 7) no 4-hour direction, or too little history, gives nothing
assert.equal(rt.intradayInputs(rows0, { ...st, direction: null }), null);
assert.equal(rt.intradayInputs(rows0.slice(0, 30), st), null);

// 8) scoring and ranking: a waiting idea is an INTRADAY item with its own evidence, the stop and targets from the hourly levels
const w0 = rt.intradayInputs(rows0, st);
const snapshot = (symbol, extra = {}) => ({ symbol, price: w0.entry + 0.3, history: [1], currency_symbol: "$", price_decimals: 2, daily_adx: { value: 25, rising: true }, daily_supertrend: { direction: "LONG" }, intraday: rt.intradayInputs(rows0, st), ...extra });
const meta = new Map();
const snaps = new Map(Array.from({ length: 60 }, (_, i) => [`S${i}`, snapshot(`S${i}`)]));
const scan = rt.buildIntradayScan(snaps, meta);
assert.equal(scan.available, true); assert.equal(scan.long_count, 60); assert.equal(scan.waiting_count, 60);
assert.equal(scan.candidates.length, 20);
assert.equal(rt.scoreIntraday(snapshot("DONE", { price: 130 }), {}), null, "price already past target 1");
assert.equal(rt.scoreIntraday(snapshot("GONE", { price: 100 }), {}), null, "price already under the stop");
assert.equal(rt.scoreIntraday(snapshot("NONE", { intraday: null }), {}), null);
// a filled idea is listed only while fresh: up to 3 hourly bars after the fill bar, then it leaves the list
const quiet = (i) => bar(51 + i, f0.entry + 0.3, f0.entry + 0.6, f0.entry - 0.2, f0.entry + 0.4);
const aged = n => { const rows = [...rows0, filled]; for (let i = 0; i < n; i++) rows.push(quiet(i)); return rt.intradayInputs(rows, st); };
assert.equal(aged(0).bars_since_fill, 1 - 1, "fill bar is the latest bar"); assert.equal(aged(3).bars_since_fill, 3);
const live = inputs => rt.scoreIntraday(snapshot("AGE", { intraday: inputs, price: f0.entry + 0.3 }), {});
assert.ok(live(aged(0)) && /latest hourly bar/.test(live(aged(0)).label), "a fresh fill is listed");
assert.ok(live(aged(3)) && /3 hourly bars ago/.test(live(aged(3)).label), "a fill 3 bars old is still listed");
assert.equal(live(aged(4)), null, "a fill 4 bars old leaves the list");
assert.ok(live(rt.intradayInputs(rows0, st)), "a waiting order is unaffected");
const ranking = rt.buildRanking({ candidates: [], toolkitScan: null, intradayScan: scan, contrarianScan: null, patternScan: null, snapshots: snaps, trend: { trend_state: "UP" }, marketId: "US" });
const item = ranking.items.find(i => i.strategy === "INTRADAY");
assert.ok(item, "an INTRADAY idea reaches the ranking");
assert.equal(item.id.startsWith("INTRADAY:"), true); assert.equal(item.evidence_id, "INTRADAY"); assert.equal(item.evidence.experimental, true);
assert.equal(item.rr_t1, 1); assert.equal(item.rr_t2, 2); assert.equal(item.tag, "4H/1H");
assert.ok(item.buy_range && item.buy_range.zones, "buy range keeps the shape the apps decode");

// 9) the short mirror: falling bars, a sell-short limit at the EMA above price, stop above, targets below, fills on a trade-up
const down = () => Array.from({ length: 50 }, (_, i) => { const c = 130 - i * 0.3; return bar(i, c + 0.1, c + 0.5, c - 0.5, c); });
const dr = down(), sst = { direction: "SHORT", signal_confirmed_at: st.signal_confirmed_at };
let de = dr[0].close; for (let i = 1; i < 50; i++) de = dr[i].close * k + de * (1 - k);
const slim = Math.round(de * 10000) / 10000;
let q = rt.intradayInputs(dr, sst);
assert.equal(q.direction, "SHORT"); assert.equal(q.status, "WAITING"); assert.equal(q.limit, slim); assert.ok(q.limit > dr[49].close, "limit above price");
assert.ok(q.stop > q.entry && q.target_1 < q.entry && q.target_2 < q.target_1, "stop above, targets below");
assert.ok(Math.abs((q.stop - q.entry) - 2 * q.atr) < 0.001 && Math.abs((q.entry - q.target_1) - (q.stop - q.entry)) < 0.001);
const dbelow = i => bar(i, 114.5, 114.8, 114.2, 114.4);
assert.equal(rt.intradayInputs([...dr, dbelow(50)], sst).status, "WAITING");
assert.equal(rt.intradayInputs([...dr, bar(50, 114.5, slim * (1 + 0.0001), 114.2, 114.4)], sst).status, "WAITING", "touching is not enough");
q = rt.intradayInputs([...dr, bar(50, 114.5, slim * (1 + 0.001), 114.2, 114.4)], sst);
assert.equal(q.status, "FILLED"); assert.equal(q.entry, slim);
assert.equal(rt.intradayInputs([...dr, bar(50, slim + 0.4, slim + 0.6, slim - 0.2, slim)], sst).entry, Math.round((slim + 0.4) * 10000) / 10000, "an open over the limit fills at the open");
const sfilled = bar(50, 114.5, slim * 1.001, 114.2, 114.4), s0 = rt.intradayInputs([...dr, sfilled], sst);
assert.equal(rt.intradayInputs([...dr, sfilled, bar(51, 114, s0.stop + 0.1, 113.9, 114)], sst), null, "short stop hit");
assert.equal(rt.intradayInputs([...dr, sfilled, bar(51, 113, 113.1, s0.target_1 - 0.1, 113)], sst), null, "short target 1 hit");
assert.equal(rt.intradayInputs([...dr, sfilled, bar(51, s0.entry - 0.3, s0.entry + 0.2, s0.entry - 0.6, s0.entry - 0.4)], sst).status, "FILLED");
assert.equal(rt.intradayInputs([...dr, ...Array.from({ length: 8 }, (_, i) => dbelow(50 + i))], sst), null, "short order expired");
const sshot = (symbol, extra = {}) => ({ symbol, price: s0.entry - 0.3, history: [1], currency_symbol: "$", price_decimals: 2, daily_adx: { value: 25, rising: true }, daily_supertrend: { direction: "SHORT" }, intraday: s0, ...extra });
assert.ok(rt.scoreIntraday(sshot("SH"), {}), "an open short scores");
assert.equal(rt.scoreIntraday(sshot("SH2", { price: s0.stop + 1 }), {}), null, "short stopped");
assert.equal(rt.scoreIntraday(sshot("SH3", { price: s0.target_1 - 1 }), {}), null, "short target reached");
const mixed = new Map([...Array.from({ length: 60 }, (_, i) => [`L${i}`, snapshot(`L${i}`)]), ["SHRT", sshot("SHRT")]]);
const mscan = rt.buildIntradayScan(mixed, meta);
assert.equal(mscan.short_count, 1); assert.equal(mscan.long_count, 60);
const mrank = rt.buildRanking({ candidates: [], toolkitScan: null, intradayScan: { available: true, candidates: [rt.scoreIntraday(sshot("SHRT"), {})] }, contrarianScan: null, patternScan: null, snapshots: mixed, trend: { trend_state: "DOWN" }, marketId: "US" });
const sitem = mrank.items.find(i => i.symbol === "SHRT");
assert.ok(sitem, "a short INTRADAY idea reaches the ranking");
assert.equal(sitem.direction, "SHORT"); assert.equal(sitem.id, "INTRADAY:SHRT:SHORT"); assert.equal(sitem.evidence_id, "INTRADAY_SHORT"); assert.ok(sitem.evidence.ev_pct < 0);
assert.ok(sitem.rules_score <= 40, "negative-edge evidence caps the score");
assert.equal(sitem.rr_t1, 1);

// 10) the $50 minimum price and 1M average volume: US stocks under either leave every scanner; other markets are untouched
const book = () => new Map([["CHEAP", { price: 49.99, avg_volume_20d: 5e6 }], ["EDGE", { price: 50, avg_volume_20d: 1e6 }], ["BIG", { price: 480, avg_volume_20d: 9e6 }], ["THIN", { price: 80, avg_volume_20d: 999999 }], ["NOVOL", { price: 90, avg_volume_20d: null }], ["NOPRICE", { avg_volume_20d: 5e6 }]]);
let b = book(); assert.equal(rt.MIN_STOCK_PRICE_USD, 50); assert.equal(rt.MIN_AVG_VOLUME_SHARES, 1000000);
assert.deepEqual(rt.applyPriceFloor(b, "US"), { price: 2, volume: 2 }); assert.deepEqual([...b.keys()], ["EDGE", "BIG"], "exactly $50 and exactly 1M stay");
b = book(); assert.deepEqual(rt.applyPriceFloor(b, "IN"), { price: 0, volume: 0 }); assert.equal(b.size, 6, "India is untouched");
b = book(); rt.applyPriceFloor(b, "FX"); assert.equal(b.size, 6, "forex is untouched");

// 11) Intraday trading (1-hour idea, 15-minute entry): 15-minute bars are built from three finished 5-minute bars; partial or unfinished buckets are dropped
const M5 = 5 * 60 * 1000, T0 = Math.floor(Date.now() / (3 * M5)) * 3 * M5 - 20 * 3 * M5;   // a 15-minute boundary, five hours ago
const b5 = (i, o, h, l, c) => ({ date: new Date(T0 + i * M5).toISOString(), open: o, high: h, low: l, close: c, volume: 100 });
const five = [b5(0, 10, 11, 9, 10.5), b5(1, 10.5, 12, 10, 11), b5(2, 11, 11.5, 8, 9), b5(3, 9, 9.5, 8.5, 9.2), b5(4, 9.2, 9.4, 9, 9.1)];   // one full bucket, one with two bars
const agg = rt.aggregate15MinuteBars(five);
assert.equal(agg.length, 1, "the bucket with two 5-minute bars is dropped");
assert.deepEqual([agg[0].open, agg[0].high, agg[0].low, agg[0].close, agg[0].volume], [10, 12, 8, 9, 300]);
assert.equal(agg[0].date, new Date(T0).toISOString());
assert.equal(rt.aggregate15MinuteBars(five, T0 + 2 * M5).length, 0, "a bucket that has not finished is not used");
// the entry runs on 15-minute rows with the 8-bar wait, and is a limit at the 15-minute 20-EMA
const Q = 15 * 60 * 1000, QS = Math.floor(Date.now() / Q) * Q - 60 * Q;
const qbar = (i, o, h, l, c) => ({ date: new Date(QS + i * Q).toISOString(), open: o, high: h, low: l, close: c });
const qrows = Array.from({ length: 50 }, (_, i) => { const c = 100 + i * 0.1; return qbar(i, c - 0.05, c + 0.2, c - 0.2, c); });
const st15 = { direction: "LONG", signal_confirmed_at: new Date(QS + 50 * Q).toISOString() };
const INT15 = { ...rt.INTRADAY_15M, now: Date.parse(st15.signal_confirmed_at) + 3600000 };   // "now" is an hour after the 1-hour signal, so the same-session rule does not depend on the clock
let r15 = rt.intradayInputs(qrows, st15, 8);
assert.equal(r15.status, "WAITING"); assert.equal(r15.bars_left, 8);
r15 = rt.intradayInputs([...qrows, qbar(50, 106, 106.5, 105.9, 106.2), qbar(51, 106, 106.5, 105.9, 106.2)], st15, 8);
assert.equal(r15.bars_left, 6, "bars left counts 15-minute bars");
assert.equal(rt.intradayInputs([...qrows, ...Array.from({ length: 8 }, (_, i) => qbar(50 + i, 106, 106.5, 105.9, 106.2))], st15, 8), null, "the order expires after 8 bars");
const w15 = rt.intradayInputs(qrows, st15, 8);
const sn15 = { symbol: "QTR", price: w15.entry + 0.1, history: [1], currency_symbol: "$", price_decimals: 2, daily_adx: { value: 25, rising: true }, daily_supertrend: { direction: "LONG" }, intraday_15m: rt.intradayInputs(qrows, st15, 8) };
const scan15 = rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`S${i}`, { ...sn15, symbol: `S${i}` }])), new Map(), INT15);
assert.equal(scan15.available, true); assert.equal(scan15.candidates.length, 20);
assert.match(scan15.candidates[0].label, /^1-hour Supertrend turned up; buy limit at the 15-minute 20-EMA, 8 15-minute bars left$/);
assert.equal(scan15.candidates[0].horizon_trading_days, 1); assert.match(scan15.method, /backtest56, plan B/); assert.doesNotMatch(scan15.method, /NOT backtested/);
// the 4H scan is unchanged by the new field
assert.match(rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`S${i}`, snapshot(`S${i}`)])), new Map()).candidates[0].label, /^4-hour Supertrend turned up; buy limit at the 1-hour 20-EMA/);

// 12) price-action structure lifts the Intraday trading score (1-hour and 15-minute reads), a change of character against takes it away
const zigzag = (start, legs, leg, up, down) => { const out = [start]; let p = start; for (let k = 0; k < legs; k++) for (let j = 0; j < leg; j++) { p *= 1 + (k % 2 === 0 ? up : -down) / 100; out.push(p); } return out; };
const sbars = closes => closes.map((c, i) => ({ date: new Date(START + i * 15 * 60000).toISOString(), open: c, high: c * 1.003, low: c * 0.997, close: c, volume: 1e5 }));
assert.equal(rt.intradayStructureRead(sbars(zigzag(100, 2, 10, 1, 1).slice(0, 30)), "LONG"), null, "under 60 bars gives null");
// find a length where the rising zig-zag has just broken structure upward, and one where it has just broken down
let upRead = null, downRead = null;
for (let n = 70; n <= 140 && !(upRead && downRead); n++) {
  const rows = sbars(zigzag(100, 16, 10, 1.2, 0.8).slice(0, n));
  const longRead = rt.intradayStructureRead(rows, "LONG"), shortRead = rt.intradayStructureRead(rows, "SHORT");
  if (!upRead && longRead.confirmed && longRead.event?.age <= 2) upRead = { longRead, shortRead, rows };
  if (!downRead && longRead.turned_against) downRead = { longRead, shortRead, rows };
}
assert.ok(upRead, "a rising zig-zag shows a fresh break of structure for a long");
assert.equal(upRead.longRead.turned_against, false); assert.equal(upRead.shortRead.confirmed, false, "the same break is no confirmation for a short");
const sn = (extra, h1) => ({ ...snapshot("STR", { intraday: null, intraday_15m: { ...rt.intradayInputs(qrows, st15, 8), structure: extra }, supertrend_1h: { direction: "LONG", structure: h1 } }) });
const scoreOf = (m15, h1) => { const x = sn(m15, h1); x.price = x.intraday_15m.entry + 0.1; return rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`T${i}`, { ...x, symbol: `T${i}` }])), new Map(), INT15).candidates[0]; };
const none = scoreOf(null, null), one = scoreOf({ confirmed: true, event: { kind: "BOS", age: 1 } }, null), both = scoreOf({ confirmed: true, event: { kind: "BOS", age: 1 } }, { confirmed: true, event: { kind: "CHOCH", age: 3 } }), bad = scoreOf({ turned_against: true, confirmed: false }, null);
assert.equal(one.score - none.score, 8); assert.equal(both.score - none.score, 20); assert.equal(none.score - bad.score, 8);
assert.equal(both.structure_strong, true); assert.equal(one.structure_strong, false); assert.equal(both.structure_confirmations, 2);
assert.match(both.structure_text, /1-hour change of character 3 bars ago; 15-minute break of structure 1 bars ago/);
assert.equal(rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`S${i}`, snapshot(`S${i}`)])), new Map()).candidates[0].structure_confirmations, undefined, "the 4H scan carries no structure fields");

// 13) volume profile (information only): POC at the fullest price, value area around it, the nearest heavy level ahead, and it never changes the score
const pbars = Array.from({ length: 150 }, (_, i) => (i % 2 ? { open: 100, high: 100.4, low: 99.8, close: 100.2, volume: 20000 } : { open: 101, high: 101.6, low: 100.9, close: 101.2, volume: 1000 }));
pbars.push(...Array.from({ length: 40 }, () => ({ open: 103, high: 103.2, low: 102.9, close: 103.1, volume: 9000 })));
const prof = rt.intradayVolumeProfile(pbars, 101.5, 0.4, "LONG");
assert.ok(prof.poc > 99.8 && prof.poc < 100.4, "the POC sits where most volume traded");
assert.ok(prof.val <= prof.poc && prof.vah >= prof.poc, "the value area surrounds the POC");
assert.ok(prof.next_node > 102.5 && prof.next_node < 103.6, "the next heavy level above the price is the 103 shelf");
assert.ok(["above the value area", "in the value area, above the POC"].includes(prof.position));
assert.equal(rt.intradayVolumeProfile(pbars, 99.5, 0.4, "SHORT").next_node, null, "no heavy level below the lowest bar");
assert.equal(rt.intradayVolumeProfile(pbars.slice(0, 50), 100, 0.4, "LONG"), null, "too few bars gives null");
const withProf = { ...sn15, intraday_15m: { ...w15, profile: prof } }, withoutProf = { ...sn15, intraday_15m: { ...w15 } };
const run = x => rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`P${i}`, { ...x, symbol: `P${i}` }])), new Map(), INT15).candidates[0];
assert.equal(run(withProf).score, run(withoutProf).score, "the profile does not change the score"); assert.deepEqual(run(withProf).volume_profile, prof); assert.equal(run(withoutProf).volume_profile, null);

// 14) the Intraday trading scan keeps a waiting limit even when price has run past target 1, drops a filled trade there, and only lists today's session while the market is open
const farUp = { ...sn15, price: w15.target_1 + 0.5 }, farFilled = { ...sn15, price: w15.target_1 + 0.5, intraday_15m: { ...sn15.intraday_15m, status: "FILLED", bars_since_fill: 1 } };
const listed = x => rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`F${i}`, { ...x, symbol: `F${i}` }])), new Map(), INT15).candidates;
assert.equal(listed(farUp).length, 20, "a waiting limit far from price is still listed"); assert.equal(listed(farUp)[0].waiting_far, true);
assert.match(listed(farUp)[0].label, /price is [\d.]+% above the limit, so it fills only on a pullback/); assert.ok(listed(farUp)[0].price_from_limit_pct > 0);
assert.equal(listed(farFilled).length, 0, "a filled trade past target 1 is over");
assert.equal(listed(sn15)[0].waiting_far, false);
assert.equal(rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`G${i}`, { ...snapshot(`G${i}`), price: w0.target_1 + 0.5 }])), new Map()).candidates.length, 0, "the 4H scan still drops a waiting order once price is past target 1");
assert.equal(rt.buildIntradayScan(new Map(Array.from({ length: 50 }, (_, i) => [`H${i}`, { ...sn15, symbol: `H${i}` }])), new Map(), { ...INT15, now: INT15.now + 30 * 3600000 }).candidates.length, 0, "yesterday's flip is not today's idea");
const closed = await rt.buildIntraday15Scan(new Map(), new Map(), new Date("2026-12-12T15:00:00Z"));   // a Saturday
assert.equal(closed.available, true); assert.equal(closed.market_closed, true); assert.equal(closed.candidates.length, 0);
const evening = await rt.buildIntraday15Scan(new Map(), new Map(), new Date("2026-12-14T21:15:00Z"));   // Monday 4:15 PM Eastern, after the close
assert.equal(evening.market_closed, true);
console.log("intraday scanner checks passed");
