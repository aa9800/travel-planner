import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

async function loadSchematicHelpers() {
  const source = readFileSync(join(webSrc, "components", "planner", "SchematicRouteMap.tsx"), "utf8");
  assert.match(source, /export function segmentIntersectsBox/, "SchematicRouteMap must export segmentIntersectsBox");
  const stripped = source
    .replace(/import[\s\S]*?;\n/g, "")
    .replace(/export function SchematicRouteMap[\s\S]*$/, "");
  const transpiled = ts.transpileModule(stripped, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`);
}

test("schematic map: detects line-segment intersection with label box", async () => {
  const { segmentIntersectsBox } = await loadSchematicHelpers();
  const box = { x1: 100, y1: 100, x2: 200, y2: 120 };

  assert.equal(segmentIntersectsBox({ x: 50, y: 110 }, { x: 250, y: 110 }, box), true);
  assert.equal(segmentIntersectsBox({ x: 150, y: 50 }, { x: 150, y: 150 }, box), true);
  assert.equal(segmentIntersectsBox({ x: 50, y: 50 }, { x: 250, y: 50 }, box), false);
  assert.equal(segmentIntersectsBox({ x: 50, y: 150 }, { x: 250, y: 150 }, box), false);
});

test("schematic map: renders all polylines before markers and labels, with label background rects", () => {
  const source = readFileSync(join(webSrc, "components", "planner", "SchematicRouteMap.tsx"), "utf8");

  const linesLayerIdx = source.indexOf('className="schematic-map__lines"');
  const stopsLayerIdx = source.indexOf('className="schematic-map__stops"');
  const labelsLayerIdx = source.indexOf('className="schematic-map__labels"');
  const labelBgIdx = source.indexOf('className="schematic-map__label-bg"');

  assert.ok(linesLayerIdx > -1, "must render a dedicated lines layer");
  assert.ok(stopsLayerIdx > linesLayerIdx, "stops layer must render after lines layer");
  assert.ok(labelsLayerIdx > stopsLayerIdx, "labels layer must render after stops layer");
  assert.ok(labelBgIdx > labelsLayerIdx, "labels must include background rects");
});
