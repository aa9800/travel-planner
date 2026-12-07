import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

async function loadDayAccent() {
  const source = readFileSync(join(webSrc, "lib", "dayAccent.ts"), "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`);
}

test("dayAccent: returns --d1 to --d6 design tokens in order and wraps after day 6", async () => {
  const { DAY_LINE_VARS, getDayAccent } = await loadDayAccent();
  const css = readFileSync(join(webSrc, "styles", "global.css"), "utf8");

  const expectedHexes = [1, 2, 3, 4, 5, 6].map((day) => {
    const match = css.match(new RegExp(`--d${day}:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(match, `global.css must define --d${day}`);
    return match[1].toLowerCase();
  });

  assert.deepEqual(DAY_LINE_VARS, [
    "var(--d1)",
    "var(--d2)",
    "var(--d3)",
    "var(--d4)",
    "var(--d5)",
    "var(--d6)",
  ]);

  expectedHexes.forEach((hex, index) => {
    assert.equal(getDayAccent(index + 1).solid.toLowerCase(), hex, `Day ${index + 1} must match --d${index + 1}`);
  });

  assert.equal(getDayAccent(7).solid.toLowerCase(), expectedHexes[0], "Day 7 wraps back to --d1");
  assert.equal(getDayAccent(0).solid.toLowerCase(), expectedHexes[0], "Day 0 falls back to --d1");
});
