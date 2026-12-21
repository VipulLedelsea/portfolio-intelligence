// Checks the debate's claim verifier with a scripted fake model: wrong figures, invented numbers, banned wording, other-side keys and bad
// rebuttal targets must be dropped; true claims must survive. Extracts the debate code from worker/runtime.js, so it tests the real code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8");
const start = source.indexOf("// ---- Bull vs bear debate"), end = source.indexOf("async function rankStoredScan");
assert.ok(start > 0 && end > start, "The debate code block must exist");
// marketStateFor lives outside this block (beside marketTrend), so the real function is lifted in with it.
const stateStart = source.indexOf("function marketStateFor"), stateFor = source.slice(stateStart, source.indexOf("\n}\n", stateStart) + 3);
assert.ok(stateStart > 0, "marketStateFor must exist");
const code = `const round=(v,d=2)=>Math.round(v*10**d)/10**d;const WORKERS_AI_RANKING_MODEL="x";
function parseModelJson(t){const a=t.indexOf("{"),b=t.lastIndexOf("}");return JSON.parse(t.slice(a,b+1))}
const cleanError=e=>String(e);\n${stateFor}\n${source.slice(start, end)}\nexport { debateFacts, runDebate, verifyDebateClaims, judgeCaseFile, verifyJudge, applyJudgeRules, tradePlans, verifyDesk, runDesk, mergeDebate, debateKey };`;
const { debateFacts, runDebate, verifyDebateClaims, judgeCaseFile, verifyJudge, applyJudgeRules, tradePlans, verifyDesk, runDesk, mergeDebate, debateKey } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const item = { symbol: "MPC", direction: "LONG", tag: "Pattern", alignment_score: 70, stop_pct: 11.5, rr_t1: 0.5, from_entry_atr: 0.2, age_days: 1, volume_ratio: null, atr_pct: 3.1, crowded: true,
  evidence: { ev_pct: 1.14, win_rate_pct: 72, n: 1010, experimental: false }, filing: { earnings_in_days: 5, earnings_confirmed: true, cautions: [] } };
const facts = debateFacts(item, "DOWN");
assert.equal(facts.volume_ratio, undefined, "A missing figure must not become a fact");
assert.equal(facts.earnings_in_days, 5);
const far = debateFacts({ ...item, filing: { earnings_in_days: 87, earnings_confirmed: false, cautions: [] } }, "DOWN");
assert.equal(far.earnings_in_days, undefined, "An earnings date months away is not a fact for the debate");
assert.equal(far.earnings_confirmed, undefined);
const keys = Object.keys(facts);
const ok = { text: "The scanner averaged 1.14% per trade over 1010 backtested trades.", facts: [{ key: "backtest_ev_pct", value: 1.14 }, { key: "backtest_trades", value: 1010 }] };
const cases = [
  [ok, true],
  [{ ...ok, facts: [{ key: "backtest_ev_pct", value: 2.5 }] }, false],                       // wrong value
  [{ text: "Win rate was 85% in the backtest.", facts: [{ key: "backtest_win_rate_pct", value: 72 }] }, false], // number in text not a real figure
  [{ text: "Earnings are 5 days away so it will rally.", facts: [{ key: "earnings_in_days", value: 5 }] }, false], // banned wording
  [{ text: "A claim that cites nothing at all here.", facts: [] }, false],
  [{ text: "A claim citing an unknown key here.", facts: [{ key: "made_up", value: 3 }] }, false],
];
for (const [claim, expected] of cases) assert.equal(verifyDebateClaims([claim], facts, keys).kept.length === 1, expected, claim.text);
assert.equal(verifyDebateClaims([ok], facts, ["stop_pct"]).kept.length, 0, "A key outside the side's pack must be rejected");
assert.equal(verifyDebateClaims([ok, ok, ok, ok], facts, keys).kept.length, 3, "At most three claims per side");
let calls = 0, seenByJudge = null;
const env = { AI: { run: async (model, p) => { calls++; const sys = p.messages[0].content;
  if (sys.includes("BULL analyst")) return { response: JSON.stringify({ claims: [ok, { text: "Win rate was 85% in the backtest.", facts: [{ key: "backtest_win_rate_pct", value: 85 }] }] }) };
  if (sys.includes("BEAR analyst")) return { response: JSON.stringify({ claims: [{ text: "Earnings are expected in 5 days, inside a 10-day hold.", facts: [{ key: "earnings_in_days", value: 5 }] }, { text: "The stop sits 11.5% from entry, wide for a 10-day idea.", facts: [{ key: "stop_pct", value: 11.5 }] }] }) };
  // The first rebuttal has a wrong figure and is dropped; the second is valid and must keep ITS target (R2), not the dropped row's (R1).
  if (sys.includes("You answer")) return { response: JSON.stringify({ rebuttals: [{ to: "R1", text: "The sample is only 5 trades.", facts: [{ key: "backtest_trades", value: 5 }] }, { to: "R2", text: "The sample is 1010 trades.", facts: [{ key: "backtest_trades", value: 1010 }] }, { to: "ZZ", text: "A rebuttal aimed at nothing real.", facts: [{ key: "stop_pct", value: 11.5 }] }] }) };
  seenByJudge = JSON.parse(p.messages[1].content);
  return { response: JSON.stringify({ decision: "PASS", conviction: "High", thesis: "Earnings in 5 days outweigh the edge.", weighed: [{ id: "I1", weight: "supports", why: "A tested edge of 1.14% per trade." }, { id: "R1", weight: "decisive", why: "The report falls inside the hold." },
    { id: "I2", weight: "noise", why: "It would gain 40% soon." }, { id: "Z9", weight: "supports", why: "Not in the file." }], key_risk: "A gap on the report.", would_change_my_mind: "Earnings passing quietly." }) }; } } };
const other = { ...item, id: "TOOLKIT:MPC:LONG", strategy: "TOOLKIT", tag: "Toolkit" };
const judged = { ...item, id: "PATTERN:MPC:LONG", strategy: "PATTERN", signals: [{ key: "rsi_14", label: "RSI (14)", value: 61, display: "61", reading: "for", evidence: "Not backtested here.", meaning: "m" }] };
const context = { payload: { ranking: { items: [judged, other], rejected: [{ symbol: "MPC", tag: "4H/1H", reason: "The signal is stale." }] }, toolkit_scan: { candidates: [{ symbol: "MPC", reasons: ["Trail rising"] }] } }, fundamentals: { market_cap: "52000000000", pe_ratio: "11.4" } };
const result = await runDebate(env, judged, "DOWN", context);
// the judge sees every scanner's case on the stock, the signals, both sides and the company figures
assert.deepEqual(seenByJudge.ideas_on_this_stock.map(i => i.scanner), ["Pattern", "Toolkit"]);
assert.deepEqual(seenByJudge.ideas_on_this_stock[1].reasons, ["Trail rising"]);
assert.equal(seenByJudge.ideas_on_this_stock_removed_by_filters.length, 1);
assert.equal(seenByJudge.signals[0].id, "S1"); assert.equal(seenByJudge.arguments_against.length, 2);
assert.equal(seenByJudge.company_figures.market_cap_billions, 52); assert.equal(seenByJudge.company_figures.price_to_earnings, 11.4);
assert.equal(result.bull.length, 1); assert.equal(result.bear.length, 2);
assert.equal(result.rebuttals.bull.length, 1, "The valid rebuttal survives"); assert.equal(result.rebuttals.bull[0].to, "R2", "A kept rebuttal keeps its own target after an earlier one is dropped");
assert.equal(result.rebuttals.bear.length, 0, "A rebuttal aimed at an unknown claim is dropped");
assert.equal(result.judge.decision, "PASS"); assert.equal(result.judge.leaning, "bear"); assert.ok(result.dropped_claims >= 2);
assert.deepEqual(result.judge.weighed.map(w => w.id), ["I1", "R1"], "an invented number or unknown id drops that row");
assert.equal(calls, 5, "Two cases, two rebuttals and one verdict");
const noCase = await runDebate({ AI: { run: async () => ({ response: JSON.stringify({ claims: [] }) }) } }, item, "DOWN");
assert.equal(noCase.judge, null, "No verdict when the judge gives no usable answer");
// the call itself: unusable answers are refused, and the code rules win over the model
const { file, labels } = judgeCaseFile(item, "DOWN", { bull: [], bear: [], rebuttals: { bull: [], bear: [] } });
const take = { decision: "TAKE", conviction: "High", thesis: "The tested edge is positive.", weighed: [{ id: "I1", weight: "decisive", why: "Tested edge." }] };
assert.ok(verifyJudge(take, file, labels));
assert.equal(verifyJudge({ ...take, decision: "MAYBE" }, file, labels), null);
assert.equal(verifyJudge({ ...take, thesis: "It will rally 30%." }, file, labels), null);
const call = verifyJudge(take, file, labels);
assert.equal(applyJudgeRules(call, item).decision, "TAKE");
assert.equal(applyJudgeRules(call, { ...item, evidence: { ...item.evidence, ev_pct: -0.4 } }).decision, "PASS");
assert.equal(applyJudgeRules(call, { ...item, stop_hit: true }).decision, "PASS");
assert.equal(applyJudgeRules(call, { ...item, strategy: "PATTERN", buy_range: { state: "EXTENDED" } }).decision, "WAIT");
assert.equal(applyJudgeRules(call, { ...item, strategy: "SUPERTREND", buy_range: { state: "EXTENDED" } }).decision, "TAKE", "trend ideas are not held to the buy range");
assert.equal(applyJudgeRules(call, { ...item, evidence: { ...item.evidence, experimental: true } }).conviction, "Low");
assert.equal(applyJudgeRules(null, item), null);
// trade plans: the price now always, a limit back at the signal price only once the price has moved past it
const trade = { ...item, price: 104, entry: 100, stop: 94, target_1: 112 };
assert.deepEqual(tradePlans(trade).map(p => [p.type, p.entry, p.risk_pct, p.reward_to_risk]), [["NOW", 104, 9.62, 0.8], ["LIMIT", 100, 6, 2]]);
assert.deepEqual(tradePlans({ ...trade, price: 99 }).map(p => p.type), ["NOW"]);
assert.deepEqual(tradePlans({ ...trade, stop_hit: true }), []);
assert.equal(applyJudgeRules(call, trade).plan.type, "NOW");
const waits = applyJudgeRules({ ...call, entry_plan: "LIMIT" }, trade);
assert.equal(waits.decision, "WAIT", "asking for the limit price is not taking it now"); assert.equal(waits.plan.entry, 100);
assert.equal(applyJudgeRules(call, { ...trade, evidence: { ...item.evidence, ev_pct: -1 } }).plan, null);
// the best-trades pick: only open calls, one per sector and direction, no invented numbers, and cash is an answer
const open = [{ id: "a", sector: "Tech", direction: "LONG" }, { id: "b", sector: "Tech", direction: "LONG" }, { id: "c", sector: "Energy", direction: "LONG" }];
const desk = verifyDesk({ headline: "Two to take.", picks: [{ id: "a", why: "Cleanest risk." }, { id: "b", why: "Also good." }, { id: "c", why: "It will rally soon." }, { id: "z", why: "Unknown." }] }, open, {});
assert.deepEqual(desk.picks.map(p => p.id), ["a"]);
assert.equal(verifyDesk({ headline: "Nothing.", picks: [] }, open, {}).headline, "No trade worth taking right now.");
assert.equal(verifyDesk({}, open, {}), null);
assert.deepEqual(await runDesk({}, [{ ...trade, debate: { judge: { decision: "PASS" } } }], "UP"), { headline: "No trade worth taking right now.", picks: [] }, "no open call needs no model");
// a stored pick is shown only while its call still stands
const stored = { items: { [trade.id]: { key: debateKey(trade), result: { judge: call } } }, desk: { headline: "One.", picks: [{ id: trade.id, why: "w" }], at: 0 } };
assert.equal(mergeDebate({ items: [trade] }, stored).desk.picks[0].plan.type, "NOW");
assert.equal(mergeDebate({ items: [{ ...trade, stop_hit: true }] }, stored).desk.picks.length, 0);
console.log("Debate checks passed");
