// Usage: node merge.mjs annA.json annB.json annotInputDir > gold.json (stderr: agreement + single-listed items to review)
import fs from "node:fs"; import path from "node:path";
const [A, Bf, dir] = process.argv.slice(2); const a = JSON.parse(fs.readFileSync(A)), b = JSON.parse(fs.readFileSync(Bf));
const norm = (x) => String(x).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
const forms = (it) => [it.name, ...(it.variants ?? [])].map(norm).filter(Boolean);
const gold = {}; const report = {};
for (const id of Object.keys(a)) {
  const text = fs.readFileSync(path.join(dir, `${id}.txt`), "utf8");
  const LA = a[id] ?? [], LB = b[id] ?? []; const usedB = new Set(); const merged = []; const singles = [];
  for (const x of LA) { const fx = new Set(forms(x)); const j = LB.findIndex((y, k) => !usedB.has(k) && forms(y).some((f) => fx.has(f)));
    if (j >= 0) { usedB.add(j); const y = LB[j]; merged.push({ name: x.name, variants: [...new Set([...(x.variants ?? []), y.name, ...(y.variants ?? [])].filter((v) => norm(v) !== norm(x.name)))], both: true }); }
    else singles.push({ from: "A", ...x }); }
  LB.forEach((y, k) => { if (!usedB.has(k)) singles.push({ from: "B", ...y }); });
  const kept = [], dropped = [];
  for (const s of singles) { const ok = text.includes(s.name) && (!s.quote || text.includes(s.quote)); (ok ? kept : dropped).push(s); }
  gold[id] = [...merged, ...kept.map((s) => ({ name: s.name, variants: (s.variants ?? []).filter((v) => text.includes(v)), both: false, from: s.from }))];
  report[id] = { A: LA.length, B: LB.length, both: merged.length, singleKept: kept.map((s) => `${s.from}:${s.name}`), singleDropped: dropped.map((s) => `${s.from}:${s.name}`), agreement: +(2 * merged.length / Math.max(1, LA.length + LB.length)).toFixed(3) };
}
console.log(JSON.stringify(gold, null, 1)); console.error(JSON.stringify(report, null, 1));
