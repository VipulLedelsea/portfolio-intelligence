// Checks the research bot: headline and filing parsing, the figures, the source check on the bot's points, and that the judge can weigh them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const source = readFileSync(fileURLToPath(new URL("../worker/runtime.js", import.meta.url)), "utf8").replace(/^export default \{/m, "const __default = {");
const rt = await import("data:text/javascript;base64," + Buffer.from(`${source}\nexport { parseHeadlines, filingList, researchFigures, verifyResearch, judgeCaseFile, researchStock };`).toString("base64"));

const now = Date.parse("2026-12-21T12:00:00Z"), today = Math.floor(now / 86400000);
const item = (title, date) => `<item><title><![CDATA[${title}]]></title><link>https://example.com/a</link><pubDate>${date}</pubDate><description>Detail &amp; more</description></item>`;
const heads = rt.parseHeadlines(item("Old news", "Mon, 01 Jun 2026 10:00:00 +0000") + item("Merger approved by NJ board", "Wed, 16 Dec 2026 21:16:00 +0000"), now);
assert.equal(heads.length, 1, "headlines older than two weeks are dropped");
assert.equal(heads[0].text, "Merger approved by NJ board. Detail & more");

const filings = rt.filingList({ form: ["8-K", "4", "425"], filingDate: ["2026-12-10", "2026-12-09", "2026-12-01"], items: ["2.02,9.01", "", ""], accessionNumber: ["0001-26-1", "x", "0001-26-2"], primaryDocument: ["a.htm", "b.htm", "c.htm"] }, 123, now);
assert.deepEqual(filings.map(f => f.text), ["8-K: reported results", "425: merger communication"]);
assert.equal(filings[0].url, "https://www.sec.gov/Archives/edgar/data/123/0001261/a.htm");

const facts = rt.researchFigures({ price: 150, earnings: { day: today - 10, date: "2026-12-11", actual: 2.0, estimate: 1.7 }, ratings: { summary: { num_buy_ratings: 1, num_hold_ratings: 10, num_sell_ratings: 3, mean_price_target: "143.25" } }, short: { currentShortPositionQuantity: 10, daysToCoverQuantity: 8.49, changePercent: 15.04, settlementDate: "2026-10-30" } }, today);
assert.deepEqual(facts.map(f => f.id), ["E1", "A1", "SI1"]);
assert.match(facts[0].text, /\+0\.2% of the share price/); assert.match(facts[1].text, /-4\.5% from the price now/);
assert.deepEqual(rt.researchFigures({ price: 150 }, today), []);

const material = { headlines: [{ id: "H1", ...heads[0] }], filings: [], facts };
const brief = rt.verifyResearch({ summary: "A merger is pending.", points: [
  { side: "watch", text: "A merger moved forward with a board approval.", source: "H1" },
  { side: "against", text: "Analysts see 1 buy against 10 holds and 3 sells.", source: "A1" },
  { side: "for", text: "Sales grew 40% last quarter.", source: "H1" },
  { side: "for", text: "Nothing backs this point at all.", source: "H9" },
  { side: "for", text: "It will rally once the deal closes.", source: "H1" } ] }, material);
assert.deepEqual(brief.points.map(p => [p.id, p.source]), [["P1", "News headline"], ["P2", "Analyst ratings"]], "invented numbers, unknown sources and predictions are dropped");
assert.equal(brief.summary, "A merger is pending.");
assert.equal(rt.verifyResearch({ summary: "Profit up 77%.", points: [] }, material).summary, null);

const { file, labels } = rt.judgeCaseFile({ id: "x", symbol: "AWK", direction: "LONG", tag: "Toolkit", strategy: "TOOLKIT", evidence: {}, signals: [] }, "UP", { bull: [], bear: [], rebuttals: { bull: [], bear: [] } }, { research: { checked_at: "t", ...brief, facts } });
assert.equal(file.research.points.length, 2); assert.equal(labels.P1, brief.points[0].text); assert.equal(labels.A1, "Analyst ratings");

// every source down: nothing is stored, so the next run tries again
const real = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("down"); };
assert.equal(await rt.researchStock({}, { symbol: "AWK", price: 150, direction: "LONG" }), null);
globalThis.fetch = real;
console.log("research bot checks passed");
