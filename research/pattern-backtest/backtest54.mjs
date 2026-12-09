// backtest54: can a Supertrend flip be acted on BEFORE the daily close? (research, not shipped)
// At two checkpoints in the session (after the 12:30 hourly bar = about 1:30pm New York, after the 14:30 bar = about 3:30pm) the
// provisional daily bar (day's open, high and low so far, checkpoint close) is run through the same Supertrend(10,3) step. If it
// flips up (and the ADX gate, taken from the previous day, passes) we "alert" and enter at the checkpoint close. Compared with the
// app's way: wait for the confirmed daily close, enter at the next open. Exit in both: a daily close under the Supertrend line.
// 0.1% cost per side, point-in-time S&P 500, one open trade per stock. Hourly bars cover Dec 2023 to Nov 2026 (about 3 years).
// Run from this folder: node backtest54.mjs
import { readFileSync } from "node:fs";
import { data, memberAt, stats, f2, mean, COST, WARM, exitSim } from "./lib14.mjs";

const SPLIT = "2025-06-30";
const hourly = JSON.parse(readFileSync("bars_1h.json", "utf8"));
const CPS = { "1:30pm": "12:30", "3:30pm": "14:30" };

// Supertrend(10,3) with its bands kept per day, same maths as lib14 so the provisional step matches.
function bands(S) {
  const n = S.n, fu = new Array(n).fill(NaN), fl = new Array(n).fill(NaN), atr = new Array(n).fill(NaN), st = new Array(n).fill(0); let prev = NaN;
  for (let i = 0; i < n; i++) { prev = i < 10 ? NaN : i === 10 ? mean(S.tr.slice(1, 11)) : (prev * 9 + S.tr[i]) / 10; atr[i] = prev; }
  for (let i = 10; i < n; i++) { const mid = (S.h[i] + S.l[i]) / 2, bu = mid + 3 * atr[i], bl = mid - 3 * atr[i];
    if (i === 10) { fu[i] = bu; fl[i] = bl; st[i] = S.c[i] >= mid ? 1 : -1; }
    else { fu[i] = (bu < fu[i - 1] || S.c[i - 1] > fu[i - 1]) ? bu : fu[i - 1]; fl[i] = (bl > fl[i - 1] || S.c[i - 1] < fl[i - 1]) ? bl : fl[i - 1];
      st[i] = st[i - 1] === -1 ? (S.c[i] > fu[i] ? 1 : -1) : (S.c[i] < fl[i] ? -1 : 1); } }
  return { fu, fl, atr, st };
}
function provisional(S, B, t, o, h, l, c) {
  const pc = S.c[t - 1], tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)), a = (B.atr[t - 1] * 9 + tr) / 10, mid = (h + l) / 2, bu = mid + 3 * a, bl = mid - 3 * a;
  const fu = (bu < B.fu[t - 1] || pc > B.fu[t - 1]) ? bu : B.fu[t - 1], fl = (bl > B.fl[t - 1] || pc < B.fl[t - 1]) ? bl : B.fl[t - 1];
  return B.st[t - 1] === -1 ? (c > fu ? 1 : -1) : (c < fl ? -1 : 1);
}
const gate = (S, t) => S.adx[t - 1] >= 20 && S.adx[t - 1] > S.adx[t - 6];   // previous day's ADX stands in for the provisional one

const res = { base: [], baseHalf: [] }; for (const k of Object.keys(CPS)) res[k] = { alerts: 0, confirmed: 0, all: [], conf: [], confNext: [] };
let checked = 0;
for (const [sym, S] of data) {
  if (sym === "SPY" || !hourly[sym]) continue;
  const B = bands(S);
  let mismatch = 0; for (let i = 20; i < S.n; i++) if (B.st[i] !== S.st[i]) mismatch++; if (mismatch) { console.log(`skip ${sym}: supertrend mismatch ${mismatch}`); continue; }
  const byDay = new Map(); for (const r of hourly[sym]) { const d = r[0].slice(0, 10); (byDay.get(d) || byDay.set(d, []).get(d)).push(r); }
  const busy = Object.fromEntries(Object.keys(CPS).map(k => [k, -1])); let busyBase = -1;
  for (let t = WARM; t < S.n - 2; t++) {
    const rows = byDay.get(S.d[t]); if (!rows || rows.length < 7) continue;
    if (!memberAt(sym, S.d[t]) || S.hasBad(t - 60, t + 130) || !(S.atr14[t] > 0)) continue;
    checked++;
    const finalFlip = S.st[t] === 1 && S.st[t - 1] === -1 && S.adx[t] >= 20 && S.adx[t] > S.adx[t - 5];
    if (finalFlip && t > busyBase) { const r = exitSim(S, t, { st: true }); if (r) { busyBase = t + r.days; r.key = sym + t; res.base.push(r); } }
    for (const [name, hhmm] of Object.entries(CPS)) {
      if (t <= busy[name] || S.st[t - 1] !== -1 || !gate(S, t)) continue;
      const cut = rows.findIndex(r => r[0].endsWith(hhmm)); if (cut < 0) continue; const part = rows.slice(0, cut + 1);
      const o = part[0][1], h = Math.max(...part.map(r => r[2])), l = Math.min(...part.map(r => r[3])), c = part[part.length - 1][4];
      if (provisional(S, B, t, o, h, l, c) !== 1) continue;
      // enter at the checkpoint close; exit on the first daily close under the Supertrend line (day t itself counts: unconfirmed means out next open)
      let exit = NaN, days = 0; for (let k = t; k < Math.min(S.n - 1, t + 120); k++) if (S.st[k] === -1) { exit = S.o[k + 1]; days = k + 1 - t; break; }
      if (!Number.isFinite(exit)) continue;
      const ret = (exit / c - 1 - 2 * COST) * 100, tr = { ret, days, date: S.d[t], key: sym + t }, R = res[name];
      busy[name] = t + days; R.alerts++; R.all.push(tr);
      if (S.st[t] === 1) { R.confirmed++; R.conf.push(tr); const rn = exitSim(S, t, { st: true }); if (rn) R.confNext.push(rn); }
    }
  }
}
const line = (name, tr) => { const s = stats(tr), a = stats(tr.filter(r => r.date < SPLIT)), b = stats(tr.filter(r => r.date >= SPLIT));
  return `${name.padEnd(44)} n=${String(s.n).padStart(4)} win ${f2(s.win, 1).padStart(5)}% avg ${f2(s.avg).padStart(6)}% days ${f2(s.days, 0).padStart(3)} | before ${SPLIT.slice(0, 7)} ${f2(a.avg).padStart(6)}% n${a.n}  after ${f2(b.avg).padStart(6)}% n${b.n}`; };
console.log(`Stock-days checked: ${checked}`);
console.log(line("App way: confirmed close, enter next open", res.base));
for (const k of Object.keys(CPS)) { const R = res[k];
  console.log(`\n--- alert at ${k} New York ---`);
  console.log(`alerts ${R.alerts}, still flipped at the close ${R.confirmed} (${f2(R.confirmed / Math.max(1, R.alerts) * 100, 0)}% hold up)`);
  console.log(line(`Act on EVERY alert, enter at ${k} price`, R.all));
  console.log(line(`  only the ones that confirmed, enter ${k}`, R.conf));
  console.log(line(`  same ones, enter next open (app way)`, R.confNext));
  console.log(line(`  the ones that did NOT confirm`, R.all.filter(x => !R.conf.includes(x))));
}

// Which confirmed flips did the 3:30pm checkpoint NOT see? (the flip only happened in the last half hour)
const seen = new Set(res["3:30pm"].conf.map(x => x.key));
console.log("\n--- confirmed daily flips, split by whether the 3:30pm checkpoint already showed them ---");
console.log(line("seen at 3:30pm (app way, next open)", res.base.filter(r => seen.has(r.key))));
console.log(line("NOT seen: flipped in the last half hour", res.base.filter(r => !seen.has(r.key))));
