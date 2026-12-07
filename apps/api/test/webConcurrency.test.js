import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");
const guardPath = join(webSrc, "lib", "communityRoutesGuard.ts");
const communityPagePath = join(webSrc, "pages", "CommunityPage.tsx");

async function loadGuardModule() {
  assert.ok(existsSync(guardPath), "communityRoutesGuard.ts must exist");
  const source = readFileSync(guardPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`;
  return import(dataUrl);
}

test("CommunityPage F6: shares a request sequence and language guard across publish and language reload", async () => {
  const { createCommunityRoutesGuard } = await loadGuardModule();
  const pageSource = readFileSync(communityPagePath, "utf8");

  assert.match(pageSource, /createCommunityRoutesGuard/);
  const beginMatches = pageSource.match(/routesGuardRef\.current\.begin\(/g) ?? [];
  assert.ok(
    beginMatches.length >= 2,
    `expected at least 2 begin() calls (loadRoutes and handlePublishRoute), got ${beginMatches.length}`,
  );
  assert.match(pageSource, /handlePublishRoute[\s\S]*?routesGuardRef\.current\.begin\(/);

  // Simulate race: publish completes in "ko", starts fetch #1; user switches to "en" (fetch #2 finishes first);
  // fetch #1 resolves late and must not overwrite "en" routes.
  let activeLang = "ko";
  let renderedRoutes = [];
  const guard = createCommunityRoutesGuard(() => activeLang);

  const publishFetchToken = guard.begin(activeLang);
  activeLang = "en";
  guard.invalidate();
  const langFetchToken = guard.begin(activeLang);

  // Language-switch fetch finishes first
  if (langFetchToken.isCurrent()) {
    renderedRoutes = ["EN Route"];
  }
  assert.deepEqual(renderedRoutes, ["EN Route"]);

  // Stale publish fetch resolves later
  if (publishFetchToken.isCurrent()) {
    renderedRoutes = ["KO Route"];
  }
  assert.deepEqual(renderedRoutes, ["EN Route"], "stale ko publish fetch must not overwrite en routes");

  // Same-language race: earlier loadRoutes starts, then publish fetch starts & finishes, then earlier loadRoutes resolves late.
  const earlierLoadToken = guard.begin(activeLang);
  const newerPublishToken = guard.begin(activeLang);
  if (newerPublishToken.isCurrent()) {
    renderedRoutes = ["EN Published Route"];
  }
  if (earlierLoadToken.isCurrent()) {
    renderedRoutes = ["EN Stale Route"];
  }
  assert.deepEqual(renderedRoutes, ["EN Published Route"]);

  // Dispose on unmount blocks subsequent updates.
  const beforeUnmountToken = guard.begin(activeLang);
  guard.dispose();
  assert.equal(beforeUnmountToken.isCurrent(), false);
});

test("CommunityPage G3: StrictMode cleanup and re-mount reactivates the routes guard while keeping pre-cleanup tokens invalid", async () => {
  const { createCommunityRoutesGuard } = await loadGuardModule();
  const pageSource = readFileSync(communityPagePath, "utf8");

  // CommunityPage mount effect must reactivate the guard on re-mount after StrictMode cleanup.
  assert.match(
    pageSource,
    /useEffect\(\(\)\s*=>\s*\{[\s\S]*?isMountedRef\.current\s*=\s*true;[\s\S]*?routesGuardRef\.current\.activate\(\);[\s\S]*?routesGuardRef\.current\.dispose\(\);[\s\S]*?\},\s*\[\]\);/,
  );

  let activeLang = "ko";
  const guard = createCommunityRoutesGuard(() => activeLang);
  assert.equal(typeof guard.activate, "function");

  // First mount in StrictMode
  const firstMountToken = guard.begin(activeLang);
  assert.equal(firstMountToken.isCurrent(), true);

  // StrictMode simulated unmount cleanup
  guard.dispose();
  assert.equal(firstMountToken.isCurrent(), false);

  // StrictMode simulated remount: effect body runs again
  guard.activate();
  const secondMountToken = guard.begin(activeLang);
  assert.equal(firstMountToken.isCurrent(), false, "token from before cleanup must stay invalid");
  assert.equal(secondMountToken.isCurrent(), true, "new token after remount must be active");
});
