// backtest56: multi-timeframe intraday test (research only): an "idea" read on a higher timeframe, then a specific entry and exit worked out on a lower one.
//   plan A: 4-hour idea, 1-hour entry/exit   (hourly bars, about 3 years)              node --max-old-space-size=12000 backtest56.mjs A
//   plan B: 1-hour idea, 15-minute entry/exit (5-minute bars -> 15 minute, ~3.5 months)  node --max-old-space-size=12000 backtest56.mjs B
// Current S&P 500, regular session, long side only. 4-hour bars are 09:30-13:30 and 13:30-16:00 (two per day), built from hourly bars.
// Ideas (signal on the idea bar's close):  flip = Supertrend(10,3) turns up on the idea timeframe;  dip = idea-timeframe uptrend (Supertrend up 5+ bars) and RSI(2) crosses under 10.
// Entries (on the entry timeframe, order valid for W bars after the idea bar closes):  next = market at the next open;  pull = limit at the entry-timeframe 20-EMA;
//   brk = buy-stop over the last 4 bars' high;  rsi = RSI(2) under 10 on the entry timeframe, buy the next open.
// Exits (R = 2 x ATR14 of the entry timeframe, hard stop at -1R always, stop first when a bar touches both, gaps fill at the open, positions may run overnight):
//   1R and 2R = all out at the target;  trailE = entry-timeframe Supertrend flips down, sell next open;  trailI = idea-timeframe Supertrend flips down, sell next open.
// Control: the same entry and exit on 4 random stocks at the same timestamp (A), and on 4 random stocks whose idea-timeframe Supertrend is already up (B, also above its entry-timeframe 20-EMA). Differences averaged per day.
// Costs: 0.02% per side (spread only) and 0.05% per side. The grid is fixed in advance; with 32 rows per idea, only |t| of about 3 or more is worth a second look.
import { readFileSync } from "node:fs";
const PLAN = process.argv[2] || "A";
const CFG = PLAN === "A" ? { file: "bars_1h.json", base: null, idea: 240, H: 140, W: 8, ideaName: "4-hour", entryName: "1-hour" } : { file: "bars_5m.json", base: 15, idea: 60, H: 104, W: 8, ideaName: "1-hour", entryName: "15-minute" };
const SD = process.env.SIDE === "short" ? -1 : 1;   // SIDE=short mirrors everything: 4-hour flip down, limit above, stop above, targets below
const TT = +(process.env.TT || 0.0003), H = CFG.H, W = CFG.W, COSTS = [0.0002, 0.0005];
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN, f2 = (x, p = 2) => Number.isFinite(x) ? x.toFixed(p) : "n/a";
const sdv = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const tstat = a => a.length > 2 ? mean(a) / (sdv(a) / Math.sqrt(a.length)) : NaN;
let seed = +(process.env.SEED || 4242); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mins = d => +d.slice(11, 13) * 60 + +d.slice(14, 16) - 570;
function aggregate(rows, m) { const out = [], last = []; let key = null, cur = null;
  rows.forEach((r, i) => { const k = r[0].slice(0, 10) + Math.floor(mins(r[0]) / m); if (k !== key) { cur = [r[0], r[1], r[2], r[3], r[4], 0]; out.push(cur); last.push(i); key = k; }
    cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.min(cur[3], r[3]); cur[4] = r[4]; cur[5] += r[5]; last[last.length - 1] = i; });
  return { out, last }; }
function prep(rows) { const n = rows.length, d = [], o = [], h = [], l = [], c = [], v = []; for (const r of rows) { d.push(r[0]); o.push(r[1]); h.push(r[2]); l.push(r[3]); c.push(r[4]); v.push(r[5] || 0); }
  const per = CFG.base ? 26 : 7, win = 20 * per, dv = new Array(n).fill(NaN), av = new Array(n).fill(NaN); { let sum = 0, sv = 0; for (let i = 0; i < n; i++) { sum += c[i] * v[i]; sv += v[i]; if (i >= win) { sum -= c[i - win] * v[i - win]; sv -= v[i - win]; } if (i >= win - 1) { dv[i] = sum / win * per; av[i] = sv / win * per; } } }   // dv: average dollars traded per day; av: average shares traded per day   // average dollars traded per day over the last 20 sessions
  const tr = h.map((x, i) => i ? Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1])) : x - l[i]);
  const atr14 = new Array(n).fill(NaN); { let s = 0; for (let i = 0; i < n; i++) { s += tr[i]; if (i >= 14) s -= tr[i - 14]; if (i >= 13) atr14[i] = s / 14; } }
  const ema20 = new Array(n).fill(NaN); { const k = 2 / 21; ema20[0] = c[0]; for (let i = 1; i < n; i++) ema20[i] = c[i] * k + ema20[i - 1] * (1 - k); }
  const rsi2 = new Array(n).fill(NaN); { let ag = 0, al = 0; for (let i = 1; i < n; i++) { const ch = c[i] - c[i - 1], g = Math.max(ch, 0), ls = Math.max(-ch, 0); if (i <= 2) { ag += g / 2; al += ls / 2; } else { ag = (ag + g) / 2; al = (al + ls) / 2; } if (i >= 2) rsi2[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
  const st = new Array(n).fill(0); { let prev = NaN, fu = NaN, fl = NaN; for (let i = 0; i < n; i++) { prev = i < 10 ? NaN : i === 10 ? tr.slice(1, 11).reduce((s, x) => s + x, 0) / 10 : (prev * 9 + tr[i]) / 10;
      if (i < 10) continue; const mid = (h[i] + l[i]) / 2, bu = mid + 3 * prev, bl = mid - 3 * prev;
      if (i === 10) { fu = bu; fl = bl; st[i] = c[i] >= mid ? 1 : -1; } else { fu = (bu < fu || c[i - 1] > fu) ? bu : fu; fl = (bl > fl || c[i - 1] < fl) ? bl : fl; st[i] = st[i - 1] === -1 ? (c[i] > fu ? 1 : -1) : (c[i] < fl ? -1 : 1); } } }
  return { n, d, o, h, l, c, v, dv, av, tr, atr14, ema20, rsi2, st }; }

// ---------- load ----------
const raw = JSON.parse(readFileSync(CFG.file, "utf8")), stocks = [];
for (const [sym, rows0] of Object.entries(raw)) { if (sym === "SPY") continue; const rowsE = CFG.base ? aggregate(rows0, CFG.base).out : rows0; if (rowsE.length < 400) continue;
  if (rowsE.some((r, i) => i && Math.abs(r[4] / rowsE[i - 1][4] - 1) > 0.4)) continue;
  const S = prep(rowsE), ag = aggregate(rowsE, CFG.idea), I = prep(ag.out); S.sym = sym; S.I = I; S.last = ag.last;
  S.ideaDone = new Int32Array(S.n).fill(-1); S.ideaAt = new Int32Array(S.n).fill(-1); ag.last.forEach((li, j) => { S.ideaDone[li] = j; });
  let cur = -1; for (let k = 0; k < S.n; k++) { if (S.ideaDone[k] >= 0) cur = S.ideaDone[k]; S.ideaAt[k] = cur; }
  S.dateIdx = new Map(S.d.map((x, i) => [x, i])); stocks.push(S); }
console.log(`plan ${PLAN}: ${CFG.ideaName} idea, ${CFG.entryName} entry/exit. ${stocks.length} stocks, entry bars per stock ${stocks[0].n}, ${stocks[0].d[0]} to ${stocks[0].d[stocks[0].n - 1]}. H=${H} bars, wait W=${W} bars.`);

// ---------- entries ----------
const ENTRIES = {
  next: (S, e0) => ({ f: e0, en: S.o[e0] }),
  pull: (S, e0) => { const lim = S.ema20[e0 - 1]; if (!(lim > 0)) return null; for (let k = e0; k < Math.min(S.n, e0 + W); k++) {
      if (SD === 1) { if (S.o[k] <= lim) return { f: k, en: S.o[k] }; if (S.l[k] <= lim * (1 - TT)) return { f: k, en: lim, intra: true }; }
      else { if (S.o[k] >= lim) return { f: k, en: S.o[k] }; if (S.h[k] >= lim * (1 + TT)) return { f: k, en: lim, intra: true }; } } return null; },
  brk: (S, e0) => { if (SD === 1) { let tr = 0; for (let k = e0 - 4; k < e0; k++) tr = Math.max(tr, S.h[k]); if (!(tr > 0)) return null; for (let k = e0; k < Math.min(S.n, e0 + W); k++) if (S.h[k] > tr * (1 + TT)) return { f: k, en: Math.max(tr * (1 + TT), S.o[k]), intra: S.o[k] < tr * (1 + TT) }; return null; }
    let tr = Infinity; for (let k = e0 - 4; k < e0; k++) tr = Math.min(tr, S.l[k]); if (!(tr > 0)) return null; for (let k = e0; k < Math.min(S.n, e0 + W); k++) if (S.l[k] < tr * (1 - TT)) return { f: k, en: Math.min(tr * (1 - TT), S.o[k]), intra: S.o[k] > tr * (1 - TT) }; return null; },
  rsi: (S, e0) => { for (let k = e0; k < Math.min(S.n, e0 + W); k++) if (SD === 1 ? S.rsi2[k - 1] < 10 : S.rsi2[k - 1] > 90) return { f: k, en: S.o[k] }; return null; },
};
const EXITS = { "1R": { t: 1 }, "2R": { t: 2 }, "3R": { t: 3 }, trailE: { type: "e" }, trailI: { type: "i" } };
function sim(S, f, en, X, intra) { const atr = S.atr14[f - 1]; if (!(atr > 0) || !(en > 0)) return null; const risk = 2 * atr, stop = en - SD * risk, tgt = X.t ? en + SD * X.t * risk : SD * Infinity, I = S.I, rk = risk / en;
  if (rk > 0.2) return null; const ret = px => SD * (px / en - 1); let k = f; const last = Math.min(S.n - 1, f + H - 1);
  for (; k <= last; k++) { if (k > f && (SD === 1 ? S.o[k] <= stop : S.o[k] >= stop)) return { r: ret(S.o[k]), risk: rk };
    if (SD === 1 ? S.l[k] <= stop : S.h[k] >= stop) return { r: ret(stop), risk: rk };
    if (intra && k === f) continue;
    if (SD === 1 ? S.h[k] >= tgt : S.l[k] <= tgt) return { r: ret(SD === 1 ? Math.max(tgt, k > f ? S.o[k] : 0) : Math.min(tgt, k > f ? S.o[k] : Infinity)), risk: rk };
    if (X.type === "e" && S.st[k] === -SD && S.st[k - 1] === SD && k + 1 < S.n) return { r: ret(S.o[k + 1]), risk: rk };
    if (X.type === "i") { const j = S.ideaDone[k]; if (j > 0 && I.st[j] === -SD && I.st[j - 1] === SD && k + 1 < S.n) return { r: ret(S.o[k + 1]), risk: rk }; } }
  return { r: ret(S.c[last]), risk: rk }; }

// ---------- idea events ----------
function ideaEvents(S, kind) { const I = S.I, out = []; let lastE = -99;
  for (let j = 12; j < I.n; j++) { let hit = false;
    if (kind === "flip") hit = I.st[j] === SD && I.st[j - 1] === -SD;
    else { let up = true; for (let q = j - 4; q <= j; q++) if (I.st[q] !== SD) { up = false; break; } hit = up && (SD === 1 ? I.rsi2[j] < 10 && I.rsi2[j - 1] >= 10 : I.rsi2[j] > 90 && I.rsi2[j - 1] <= 90); }
    if (!hit) continue; const e0 = S.last[j] + 1; if (e0 < 30 || e0 >= S.n - H - 2 || e0 - lastE < 12 || !(S.dv[e0 - 1] >= MINDV) || !(S.c[e0 - 1] >= MINPX) || !(S.av[e0 - 1] >= MINAV)) continue; lastE = e0; out.push(e0); }
  return out; }
function draw(T, self, needUp, cnt) { const res = []; for (let tries = 0; tries < 80 && res.length < cnt; tries++) { const C = stocks[Math.floor(rnd() * stocks.length)]; if (C === self) continue; const e = C.dateIdx.get(T); if (e === undefined || e < 30 || e >= C.n - H - 2 || !(C.dv[e - 1] >= MINDV) || !(C.c[e - 1] >= MINPX) || !(C.av[e - 1] >= MINAV)) continue;
    if (needUp) { const j = C.ideaAt[e - 1]; if (j < 11 || C.I.st[j] !== SD || !(SD === 1 ? C.c[e - 1] > C.ema20[e - 1] : C.c[e - 1] < C.ema20[e - 1])) continue; } if (res.some(x => x.C === C)) continue; res.push({ C, e }); } return res; }

// ---------- run ----------
const LIQ = !!process.env.LIQ, MINDV = +(process.env.MINDV || 0), MINPX = +(process.env.MINPX || 0), MINAV = +(process.env.MINAV || 0);   // MINDV: only ideas (and control stocks) with at least this many dollars traded per day
const NC = +(process.env.NC || 4), eNames = Object.keys(ENTRIES), xNames = Object.keys(EXITS);
for (const kind of (process.env.KINDS || "flip,dip").split(",")) {
  const R = {}; for (const e of eNames) for (const x of xNames) R[e + "|" + x] = [];
  let nEv = 0;
  for (const S of stocks) for (const e0 of ideaEvents(S, kind)) { nEv++; const T = S.d[e0], day = T.slice(0, 10), cA = draw(T, S, false, NC), cB = draw(T, S, true, NC);
    for (const en of eNames) { const fill = ENTRIES[en](S, e0); const cAf = cA.map(c => ({ c, f: ENTRIES[en](c.C, c.e) })).filter(z => z.f), cBf = cB.map(c => ({ c, f: ENTRIES[en](c.C, c.e) })).filter(z => z.f);
      for (const xn of xNames) { const X = EXITS[xn]; const me = fill ? sim(S, fill.f, fill.en, X, fill.intra) : null; if (!me) { R[en + "|" + xn].push(null); continue; }
        const ca = cAf.map(z => sim(z.c.C, z.f.f, z.f.en, X, z.f.intra)).filter(Boolean).map(z => z.r), cb = cBf.map(z => sim(z.c.C, z.f.f, z.f.en, X, z.f.intra)).filter(Boolean).map(z => z.r);
        R[en + "|" + xn].push({ day, dv: S.dv[e0 - 1], av: S.av[e0 - 1], px: S.c[e0 - 1], r: me.r, risk: me.risk, a: ca.length ? mean(ca) : NaN, b: cb.length ? mean(cb) : NaN }); } } }
  console.log(`\n=== idea: ${kind === "flip" ? `${CFG.ideaName} Supertrend flips up` : `${CFG.ideaName} uptrend + RSI(2) dip under 10`} (${nEv} events) ===`);
  console.log("entry|exit      fills  win%  avg gross | net 0.02%/side  net 0.05%/side | stop% | vs random(A) t, days | vs uptrend random(B) t | A first/second half");
  for (const en of eNames) for (const xn of xNames) { const all = R[en + "|" + xn], tr = all.filter(Boolean); if (tr.length < 30) { console.log(`${en}|${xn}`.padEnd(13), "fills", tr.length, "(too few)"); continue; }
    const dayDiff = key => { const m = new Map(); for (const z of tr) if (Number.isFinite(z[key])) { let p = m.get(z.day); if (!p) m.set(z.day, p = []); p.push(z.r - z[key]); } return [...m.entries()].map(([d, v]) => [d, mean(v)]); };
    const dA = dayDiff("a"), dB = dayDiff("b"), days = tr.map(z => z.day).sort(), mid = days[days.length >> 1], h1 = dA.filter(([d]) => d < mid).map(x => x[1]), h2 = dA.filter(([d]) => d >= mid).map(x => x[1]);
    if (process.env.YEARLY && en !== "next") { const ys = {}; for (const z of tr) if (Number.isFinite(z.a)) (ys[z.day.slice(0, 4)] ||= new Map()).set(z.day, [...(ys[z.day.slice(0, 4)].get(z.day) || []), z.r - z.a]); console.log("   by year, vs A:", Object.entries(ys).map(([y, m]) => { const v = [...m.values()].map(mean); return `${y} ${f2(mean(v) * 100, 3)}% (t ${f2(tstat(v), 1)}, ${v.length}d)`; }).join(" | ")); }
    const g = mean(tr.map(z => z.r)) * 100, win = tr.filter(z => z.r > 0).length / tr.length * 100;
    console.log(`${en}|${xn}`.padEnd(13), String(tr.length).padStart(6), f2(win, 1).padStart(5), f2(g, 3).padStart(8) + "%", "|", f2(g - 2 * COSTS[0] * 100, 3).padStart(8) + "%", f2(g - 2 * COSTS[1] * 100, 3).padStart(10) + "%", "|", f2(mean(tr.map(z => z.risk)) * 100, 2).padStart(5),
      "|", f2(mean(dA.map(x => x[1])) * 100, 3).padStart(7) + "%", `(t ${f2(tstat(dA.map(x => x[1])), 1)}, ${dA.length}d)`, "|", f2(mean(dB.map(x => x[1])) * 100, 3).padStart(7) + "%", `(t ${f2(tstat(dB.map(x => x[1])), 1)})`, "|", f2(mean(h1) * 100, 3) + "% / " + f2(mean(h2) * 100, 3) + "%"); }

  if (LIQ) { const FLOORS = [0, 50e6, 100e6, 200e6, 400e6, 800e6], PX = [0, 20, 50, 100];
    const vr = a => a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / Math.max(1, a.length - 1), welch = (a, b) => (a.length < 20 || b.length < 20) ? NaN : (mean(a) - mean(b)) / Math.sqrt(vr(a) / a.length + vr(b) / b.length);
    const rowOf = (label, tr, out) => { const g = mean(tr.map(z => z.r)) * 100; return `   ${label.padEnd(26)} n=${String(tr.length).padStart(5)} win ${f2(tr.filter(z => z.r > 0).length / tr.length * 100, 1).padStart(5)}% net ${f2(g - 2 * COSTS[0] * 100, 3).padStart(7)}%` + (out ? ` | below the floor: n=${String(out.length).padStart(5)} net ${f2(mean(out.map(z => z.r)) * 100 - 2 * COSTS[0] * 100, 3).padStart(7)}%  t ${f2(welch(tr.map(z => z.r), out.map(z => z.r)), 1)}` : "") + ` | stop ${f2(mean(tr.map(z => z.risk)) * 100, 2)}%`; };
    for (const key of ["next|1R", "next|2R", "pull|1R", "pull|2R", "pull|trailI"]) { const all = (R[key] || []).filter(z => z && Number.isFinite(z.dv));
      console.log(`  -- liquidity floors (average $ traded per day, last 20 sessions), ${kind} ${key}, ${all.length} trades --`);
      for (const f of FLOORS) { const keep = all.filter(z => z.dv >= f), out = all.filter(z => z.dv < f); if (keep.length >= 30) console.log(rowOf(`daily $ volume >= ${f / 1e6}M`, keep, f ? out : null)); }
      for (const f of [0.5e6, 1e6, 2e6, 4e6, 8e6]) { const keep = all.filter(z => z.av >= f), out = all.filter(z => z.av < f); if (keep.length >= 30 && out.length >= 30) console.log(rowOf(`avg volume >= ${f / 1e6}M sh/day`, keep, out)); }
      { const qa = [...all].sort((a, b) => a.av - b.av), qq = i => qa.slice(Math.floor(qa.length * i / 5), Math.floor(qa.length * (i + 1) / 5)); [0, 1, 2, 3, 4].forEach(i => { const b = qq(i); if (b.length) console.log(rowOf(`volume fifth ${i + 1} (${f2(b[0].av / 1e6, 2)}M-${f2(b.at(-1).av / 1e6, 1)}M sh)`, b)); }); }
      for (const f of PX) { const keep = all.filter(z => z.px >= f), out = all.filter(z => z.px < f); if (keep.length >= 30 && f) console.log(rowOf(`price >= $${f}`, keep, out)); }
      const qs = [...all].sort((a, b) => a.dv - b.dv); const q = i => qs.slice(Math.floor(qs.length * i / 5), Math.floor(qs.length * (i + 1) / 5)); [0, 1, 2, 3, 4].forEach(i => { const b = q(i); if (b.length) console.log(rowOf(`dollar-volume fifth ${i + 1} (${f2(b[0].dv / 1e6, 0)}M-${f2(b.at(-1).dv / 1e6, 0)}M)`, b)); }); } }
}
