// Usage: node evalA.mjs out-old.json out-new.json out-new2.json
import fs from "node:fs";
import { tripLen, median, quantile, stdev, wilcoxonLess } from "./stats.mjs";
const meta = JSON.parse(fs.readFileSync(new URL("./trips.meta.json", import.meta.url)));
const [O, N, N2] = process.argv.slice(2).map((f) => new Map(JSON.parse(fs.readFileSync(f)).map((x) => [x.tripId, x])));
const planned = meta.trips.length;
const sig = (days) => days.map((d) => d.map((p) => p.placeId).join(">")).join("|");
let aaMismatch = 0; const rows = []; const invalid = { old: [], new: [] };
for (const t of meta.trips) {
  const o = O.get(t.tripId), n = N.get(t.tripId), n2 = N2.get(t.tripId);
  if (!o.valid) invalid.old.push([t.tripId, o.reasons]); if (!n.valid) invalid.new.push([t.tripId, n.reasons]);
  const ln = tripLen(n.days, t.start), ln2 = tripLen(n2.days, t.start); if (Math.abs(ln - ln2) > 1e-9 || sig(n.days) !== sig(n2.days)) aaMismatch++;
  const lo = tripLen(o.days, t.start), li = tripLen(t.input, t.start);
  rows.push({ ...t, valid: o.valid && n.valid, input: li, old: lo, new: ln, rel: (ln - lo) / lo,
    newKeptInput: sig(n.days) === sig(t.input), oldKeptInput: sig(o.days) === sig(t.input),
    balOld: stdev(o.days.map((d) => d.length)), balNew: stdev(n.days.map((d) => d.length)), msOld: o.ms, msNew: n.ms });
}
const V = rows.filter((r) => r.valid); const rel = V.map((r) => r.rel);
const gate = { planned, valid: V.length, invalidOld: invalid.old.length, invalidNew: invalid.new.length, ok: V.length >= 0.95 * planned && invalid.old.length <= 0.05 * planned && invalid.new.length <= 0.05 * planned && V.length > 0 };
// bootstrap of the median
let s = 7; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const meds = []; for (let b = 0; b < 2000; b++) meds.push(median(rel.map(() => rel[Math.floor(rnd() * rel.length)])));
const wil = wilcoxonLess(V.map((r) => r.new - r.old));
const A1 = { medianRel: median(rel), oneSided95Upper: quantile(meds, 0.95), ci95: [quantile(meds, 0.025), quantile(meds, 0.975)], wilcoxon: wil };
A1.pass = gate.ok && A1.medianRel <= -0.03 && A1.oneSided95Upper < 0 && wil.p < 0.05;
const within = rows.filter((r) => r.valid && r.rel <= 0.01).length;
const A2 = { shareWithin1pctOfPlanned: within / planned, p95Rel: quantile(rel, 0.95), maxRel: Math.max(...rel) };
A2.pass = gate.ok && A2.shareWithin1pctOfPlanned >= 0.9 && A2.p95Rel <= 0.05;
const M = V.filter((r) => r.days > 1); const bd = M.map((r) => r.balNew - r.balOld);
const A3 = { n: M.length, medianDiff: median(bd), worseShare: bd.filter((x) => x > 1e-9).length / M.length, betterShare: bd.filter((x) => x < -1e-9).length / M.length };
A3.pass = gate.ok && A3.medianDiff <= 0 && A3.worseShare <= 0.25;
const R = V.filter((r) => r.inputType === "random");
const controls = { aaMismatch, randomInput: { n: R.length, oldLongerThanInput: R.filter((r) => r.old > r.input + 1e-9).length, newLongerThanInput: R.filter((r) => r.new > r.input + 1e-9).length },
  arrangedInput: (() => { const A = V.filter((r) => r.inputType === "arranged"); return { n: A.length, oldLongerThanInput: A.filter((r) => r.old > r.input + 1e-9).length, newLongerThanInput: A.filter((r) => r.new > r.input + 1e-9).length, medianOldVsInput: median(A.map((r) => (r.old - r.input) / r.input)), medianNewVsInput: median(A.map((r) => (r.new - r.input) / r.input)) }; })() };
const wtl = { newShorter: V.filter((r) => r.rel < -1e-9).length, tie: V.filter((r) => Math.abs(r.rel) <= 1e-9).length, newLonger: V.filter((r) => r.rel > 1e-9).length };
const kept = { newKeptInput: V.filter((r) => r.newKeptInput).length, oldKeptInput: V.filter((r) => r.oldKeptInput).length, newKeptInputRandom: R.filter((r) => r.newKeptInput).length };
const totalsKm = { input: +V.reduce((a, r) => a + r.input, 0).toFixed(1), old: +V.reduce((a, r) => a + r.old, 0).toFixed(1), new: +V.reduce((a, r) => a + r.new, 0).toFixed(1) };
const runtimeMs = { old: { median: median(V.map((r) => r.msOld)), p95: quantile(V.map((r) => r.msOld), 0.95) }, new: { median: median(V.map((r) => r.msNew)), p95: quantile(V.map((r) => r.msNew), 0.95) } };
const f = {}; for (const r of V) for (const k of [`stops=${r.stops}`, `days=${r.days}`, `mode=${r.mode}`, `input=${r.inputType}`, `start=${r.withStart}`]) (f[k] ??= []).push(r.rel);
const byFactor = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, { n: v.length, medianRel: +median(v).toFixed(4), newShorter: v.filter((x) => x < -1e-9).length, newLonger: v.filter((x) => x > 1e-9).length }]));
const worst = V.slice().sort((a, b) => b.rel - a.rel).slice(0, 5).map((r) => ({ id: r.tripId, stops: r.stops, days: r.days, mode: r.mode, input: r.inputType, rel: +r.rel.toFixed(3) }));
console.log(JSON.stringify({ gate, invalid, controls, A1, A2, A3, wtl, kept, totalsKm, runtimeMs, byFactor, worst }, null, 1));
