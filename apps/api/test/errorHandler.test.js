import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";
import { listen } from "./helpers/httpApp.js";

const { createApp } = await import("../src/app.js");

let server;
const logged = [];
const originalConsoleError = console.error;

before(async () => {
  console.error = (...args) => logged.push(args);
  server = await listen(createApp());
});

after(async () => {
  console.error = originalConsoleError;
  await server.close();
});

test("item10: unexpected errors return a generic 500 and are logged", async () => {
  installFakeDb(() => {
    throw new Error("ER_ACCESS_DENIED_ERROR: Access denied for user 'root'@'10.0.0.5'");
  });
  logged.length = 0;

  const response = await fetch(`${server.baseUrl}/api/community/routes`);
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.message, "서버 오류가 발생했습니다.");
  assert.ok(!JSON.stringify(body).includes("ER_ACCESS_DENIED"));
  assert.ok(logged.some((args) => args.some((arg) => String(arg?.message ?? arg).includes("ER_ACCESS_DENIED"))));
});

test("item10: deliberate 4xx errors keep their message", async () => {
  const response = await fetch(`${server.baseUrl}/api/auth/me`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.message, "로그인이 필요합니다.");
});
