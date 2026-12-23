import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

async function loadWeatherRangeHelper() {
  const source = readFileSync(join(webSrc, "lib", "weatherApi.ts"), "utf8")
    .replace(/import\s+\{[^}]*\}\s+from\s+"@\/i18n\/LanguageProvider";?\n?/, "const translate = (k) => k;\n")
    .replace(/import\s+\{[^}]*\}\s+from\s+"\.\/http";?\n?/, "const apiFetch = fetch;\n");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`);
}

test("weather forecast range: accepts today through +15 days and rejects past/far-future/invalid dates", async () => {
  const mod = await loadWeatherRangeHelper();
  assert.equal(typeof mod.isWeatherDateInForecastRange, "function");

  const now = new Date(2026, 11, 7, 10, 0, 0); // 2026-12-07 local
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-06", now), false);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-07", now), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-22", now), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-23", now), false);
  assert.equal(mod.isWeatherDateInForecastRange("2026-07-20", now), false);
  assert.equal(mod.isWeatherDateInForecastRange("2027-05-01", now), false);
  assert.equal(mod.isWeatherDateInForecastRange("not-a-date", now), false);
  assert.equal(mod.isWeatherDateInForecastRange("", now), false);
});

test("weather forecast range F10: handles local midnight and year rollover boundaries accurately", async () => {
  const mod = await loadWeatherRangeHelper();

  const beforeMidnight = new Date(2026, 11, 7, 23, 59, 59, 999);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-06", beforeMidnight), false);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-07", beforeMidnight), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-22", beforeMidnight), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-23", beforeMidnight), false);

  const atMidnight = new Date(2026, 11, 8, 0, 0, 0, 0);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-07", atMidnight), false);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-08", atMidnight), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-23", atMidnight), true);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-24", atMidnight), false);

  const yearEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
  assert.equal(mod.isWeatherDateInForecastRange("2026-12-31", yearEnd), true);
  assert.equal(mod.isWeatherDateInForecastRange("2027-01-15", yearEnd), true);
  assert.equal(mod.isWeatherDateInForecastRange("2027-01-16", yearEnd), false);
});

test("weather forecast range web: PlannerPage skips fetch outside range and i18n defines quiet out-of-range keys", () => {
  const plannerPage = readFileSync(join(webSrc, "pages", "PlannerPage.tsx"), "utf8");
  const koSource = readFileSync(join(webSrc, "i18n", "ko.ts"), "utf8");
  const enSource = readFileSync(join(webSrc, "i18n", "en.ts"), "utf8");

  assert.match(plannerPage, /isWeatherDateInForecastRange/);
  for (const key of ["weather.outOfRangeTitle", "weather.outOfRange"]) {
    assert.ok(koSource.includes(`"${key}"`), `ko.ts must define ${key}`);
    assert.ok(enSource.includes(`"${key}"`), `en.ts must define ${key}`);
  }
});
