// Usage: node evalB.mjs gold.json old.json new.json [old2.json new2.json] ; uses field "app" (and "rawNoCtx" etc. via FIELD env)
import fs from "node:fs";
import { wilcoxonLess } from "./stats.mjs";
const [G, O, N, O2, N2] = process.argv.slice(2).map((f) => f && JSON.parse(fs.readFileSync(f)));
const FIELD = process.env.FIELD ?? "app";
const norm = (x) => String(x).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
const isKo = (s) => /[가-힣]/.test(s);
function eq(c, g, lenient) { const cn = norm(c); const fs_ = [g.name, ...(g.variants ?? [])].map(norm);
  if (fs_.includes(cn)) return 2;
  if (!lenient) return 0;
  for (const f of fs_) { const [sh, lo] = cn.length <= f.length ? [cn, f] : [f, cn]; const min = isKo(sh) ? 3 : 4; if (sh.length >= min && lo.includes(sh)) return 1; }
  return 0; }
// Maximum bipartite matching (Kuhn), reference items in list order, candidates in output order; exact edges tried first.
function match(cands, gold, lenient) { const owner = new Array(cands.length).fill(-1);
  const adj = gold.map((g) => { const e = cands.map((c, j) => [eq(c, g, lenient), j]).filter(([w]) => w > 0); e.sort((x, y) => y[0] - x[0] || x[1] - y[1]); return e.map(([, j]) => j); });
  const tryG = (i, seen) => { for (const j of adj[i]) { if (seen.has(j)) continue; seen.add(j); if (owner[j] < 0 || tryG(owner[j], seen)) { owner[j] = i; return true; } } return false; };
  let m = 0; for (let i = 0; i < gold.length; i++) if (tryG(i, new Set())) m++; return m; }
function score(cands, gold, lenient) { const m = match(cands, gold, lenient); const p = cands.length ? m / cands.length : 0, r = gold.length ? m / gold.length : 0; return { n: cands.length, m, p, r, f1: p + r ? 2 * p * r / (p + r) : 0 }; }
const ids = Object.keys(G).filter((id) => G[id].length >= 3 && O[id] && N[id] && O[id].transcriptChars >= 500 && N[id].transcriptChars >= 500);
const res = {}; for (const lenient of [false, true]) { const per = ids.map((id) => ({ id, old: score(O[id][FIELD], G[id], lenient), new: score(N[id][FIELD], G[id], lenient), gold: G[id].length }));
  const d = per.map((x) => x.new.f1 - x.old.f1); const mean = d.reduce((a, b) => a + b, 0) / d.length;
  let s = 11; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const bs = []; for (let k = 0; k < 2000; k++) { const x = d.map(() => d[Math.floor(rnd() * d.length)]); bs.push(x.reduce((a, b) => a + b, 0) / x.length); } bs.sort((a, b) => a - b);
  const recallUp = per.filter((x) => x.new.r > x.old.r + 1e-12).length;
  const avg = (k, v) => per.reduce((a, x) => a + x[v][k], 0) / per.length;
  res[lenient ? "lenient" : "exact"] = { valid: ids.length, macro: { old: { p: avg("p", "old"), r: avg("r", "old"), f1: avg("f1", "old") }, new: { p: avg("p", "new"), r: avg("r", "new"), f1: avg("f1", "new") } },
    meanF1Diff: mean, ci95: [bs[49], bs[1949]], wilcoxonGreater: wilcoxonLess(d.map((x) => -x)), recallUp, per }; }
res.gate = { valid: ids.length, ok: ids.length >= 8 };
res.B1pass = res.gate.ok && res.exact.meanF1Diff >= 0.05 && res.exact.ci95[0] > 0;
res.B2met = res.gate.ok && res.exact.recallUp >= 7;
if (O2 && N2) res.aa = { oldSame: JSON.stringify(O) === JSON.stringify(O2), newSame: JSON.stringify(N) === JSON.stringify(N2) };
console.log(JSON.stringify(res, null, 1));
