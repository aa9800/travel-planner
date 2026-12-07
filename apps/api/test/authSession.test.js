import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { installFakeDb } from "./helpers/fakeDb.js";
import { listen } from "./helpers/httpApp.js";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { createUserSession } = await import("../src/modules/auth/session.store.js");

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

let server;

before(async () => {
  server = await listen(createApp());
});

after(async () => {
  await server.close();
});

test("auth session: GET /api/auth/session returns 200 with user: null when logged out", async () => {
  const response = await fetch(`${server.baseUrl}/api/auth/session`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("vary") ?? "", /\bCookie\b/i);
  assert.equal(body.authenticated, false);
  assert.equal(body.user, null);
});

test("auth session: GET /api/auth/session returns 200 with active user when session cookie is valid", async () => {
  installFakeDb((sql) => {
    if (/FROM users/.test(sql) && /WHERE id = \?/.test(sql)) {
      return [[{
        id: 77,
        email: "session@example.com",
        nickname: "SessionUser",
        provider: "local",
        status: "active",
        role: "user",
        last_login_at: "2026-12-07T00:00:00.000Z",
      }]];
    }
    return [[]];
  });

  const session = await createUserSession({
    id: 77,
    email: "session@example.com",
    nickname: "SessionUser",
    provider: "local",
    status: "active",
  });
  const cookie = `${env.session.cookieName}=${session.id}`;

  const response = await fetch(`${server.baseUrl}/api/auth/session`, {
    headers: { cookie },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("vary") ?? "", /\bCookie\b/i);
  assert.equal(body.authenticated, true);
  assert.equal(body.user.userId, 77);
  assert.equal(body.user.nickname, "SessionUser");
});

test("auth session F10: GET /api/auth/session returns unauthenticated for blocked user and invalid cookie", async () => {
  installFakeDb((sql) => {
    if (/FROM users/.test(sql) && /WHERE id = \?/.test(sql)) {
      return [[{
        id: 88,
        email: "blocked@example.com",
        nickname: "BlockedUser",
        provider: "local",
        status: "blocked",
        role: "user",
        last_login_at: "2026-12-07T00:00:00.000Z",
      }]];
    }
    return [[]];
  });

  const blockedSession = await createUserSession({
    id: 88,
    email: "blocked@example.com",
    nickname: "BlockedUser",
    provider: "local",
    status: "blocked",
  });

  const blockedRes = await fetch(`${server.baseUrl}/api/auth/session`, {
    headers: { cookie: `${env.session.cookieName}=${blockedSession.id}` },
  });
  const blockedBody = await blockedRes.json();

  assert.equal(blockedRes.status, 200);
  assert.equal(blockedRes.headers.get("cache-control"), "no-store");
  assert.match(blockedRes.headers.get("vary") ?? "", /\bCookie\b/i);
  assert.equal(blockedBody.authenticated, false);
  assert.equal(blockedBody.user, null);

  const invalidRes = await fetch(`${server.baseUrl}/api/auth/session`, {
    headers: { cookie: `${env.session.cookieName}=nonexistent-session-token` },
  });
  const invalidBody = await invalidRes.json();

  assert.equal(invalidRes.status, 200);
  assert.equal(invalidRes.headers.get("cache-control"), "no-store");
  assert.match(invalidRes.headers.get("vary") ?? "", /\bCookie\b/i);
  assert.equal(invalidBody.authenticated, false);
  assert.equal(invalidBody.user, null);
});

test("auth session web: AppShell, CommunityPage, PlannerPage, and AiLabPage check session before protected requests", () => {
  const appShell = readFileSync(join(webSrc, "app", "shell", "AppShell.tsx"), "utf8");
  const communityPage = readFileSync(join(webSrc, "pages", "CommunityPage.tsx"), "utf8");
  const plannerPage = readFileSync(join(webSrc, "pages", "PlannerPage.tsx"), "utf8");
  const aiLabPage = readFileSync(join(webSrc, "pages", "AiLabPage.tsx"), "utf8");

  assert.match(appShell, /fetchSession/);
  assert.doesNotMatch(appShell, /fetchMe\(/);
  assert.match(communityPage, /fetchSession/);
  assert.match(plannerPage, /fetchSession/);
  assert.match(aiLabPage, /fetchSession/);
});
