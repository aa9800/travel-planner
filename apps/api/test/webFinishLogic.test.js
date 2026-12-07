import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

async function loadAiLabPlaceStatus() {
  const source = readFileSync(join(webSrc, "lib", "aiLabPlaceStatus.ts"), "utf8");
  const stripped = source.replace(/import[\s\S]*?;\n/g, "");
  const transpiled = ts.transpileModule(stripped, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`);
}

async function loadRouteMarketCardHelpers() {
  const source = readFileSync(join(webSrc, "components", "cards", "RouteMarketCard.tsx"), "utf8");
  assert.match(source, /export function galleryFor/, "RouteMarketCard must export galleryFor");
  const stripped = source
    .replace(/import[\s\S]*?;\n/g, "")
    .replace(/export function RouteMarketCard[\s\S]*$/, "");
  const transpiled = ts.transpileModule(stripped, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`);
}

test("aiLabPlaceStatus: returns warn tone when all extracted places are unverified", async () => {
  const { getExtractionFeedbackTone } = await loadAiLabPlaceStatus();
  assert.equal(typeof getExtractionFeedbackTone, "function");

  assert.equal(
    getExtractionFeedbackTone([
      { placeId: null, lat: null, lng: null, locationStatus: "unverified", locationVerified: false },
      { placeId: null, lat: 0, lng: 0, locationStatus: "unverified", locationVerified: false },
    ]),
    "warn",
  );

  assert.equal(
    getExtractionFeedbackTone([
      { placeId: "p1", lat: 37.57, lng: 126.97, locationStatus: "verified", locationVerified: true },
      { placeId: null, lat: null, lng: null, locationStatus: "unverified", locationVerified: false },
    ]),
    "success",
  );

  assert.equal(getExtractionFeedbackTone([]), "success");
});

test("aiLabPlaceStatus F8: computes banner tone from result.extraction first and falls back to overview[0]", async () => {
  const { resolveExtractionFeedbackTone } = await loadAiLabPlaceStatus();
  assert.equal(typeof resolveExtractionFeedbackTone, "function");

  const unverified = [{ placeId: null, lat: null, lng: null, locationStatus: "unverified", locationVerified: false }];
  const verified = [{ placeId: "p1", lat: 37.57, lng: 126.97, locationStatus: "verified", locationVerified: true }];

  // When result.extraction has all unverified places but overview[0] has verified places, tone must be warn
  assert.equal(
    resolveExtractionFeedbackTone({ places: unverified }, [{ places: verified }]),
    "warn",
  );

  // When result.extraction has verified places but overview[0] has unverified places, tone must be success
  assert.equal(
    resolveExtractionFeedbackTone({ places: verified }, [{ places: unverified }]),
    "success",
  );

  // When result.extraction is null, fall back to overview[0]
  assert.equal(
    resolveExtractionFeedbackTone(null, [{ places: unverified }]),
    "warn",
  );

  const aiLabPage = readFileSync(join(webSrc, "pages", "AiLabPage.tsx"), "utf8");
  assert.match(aiLabPage, /resolveExtractionFeedbackTone\(\s*result\.extraction/);
});

test("routeMarketCard: maps Hokkaido Biei & Furano route away from tropical coast photos", async () => {
  const { galleryFor } = await loadRouteMarketCardHelpers();
  const hokkaidoImages = galleryFor({
    id: "16009",
    title: "Hokkaido Biei & Furano Drive (3 Days)",
    destination: "Hokkaido",
    theme: "coast",
  });
  const laImages = galleryFor({
    id: "16010",
    title: "LA Coastal Drive (2 Days)",
    destination: "Los Angeles",
    theme: "coast",
  });

  assert.equal(hokkaidoImages.length, 3);
  assert.equal(laImages.length, 3);
  const laSet = new Set(laImages);
  for (const url of hokkaidoImages) {
    assert.ok(!laSet.has(url), `Hokkaido should not reuse tropical coast photo ${url}`);
  }
});
