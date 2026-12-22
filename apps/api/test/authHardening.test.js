import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import { installFakeDb } from "./helpers/fakeDb.js";

const { env } = await import("../src/config/env.js");
const { changeCurrentUserPassword, loginUser, registerUser } = await import("../src/modules/auth/auth.service.js");
const { resolveOptionalAuth } = await import("../src/modules/auth/auth.middleware.js");
const { updateUserSession } = await import("../src/modules/auth/session.store.js");
const { createLoginThrottle } = await import("../src/modules/auth/loginThrottle.js");

function installAccount(status = "active") {
  const row = {
    id: 1, email: "a@b.test", nickname: "user", provider: "local", status, role: "user",
    password_hash: bcrypt.hashSync("first-password", 4),
  };
  const calls = installFakeDb((sql, params) => {
    if (/SET password_hash/.test(sql)) row.password_hash = params[0];
    return /FROM users/.test(sql) ? [[{ ...row }]] : [{ affectedRows: 1 }];
  });
  return calls;
}

const requestWith = (sessionId) => ({ cookies: { [env.session.cookieName]: sessionId } });

test("changing the password ends the other sessions and keeps the current one", async () => {
  installAccount();
  const login = () => loginUser({ email: "a@b.test", password: "first-password" });
  const current = await login();
  const other = await login();
  assert.ok(await resolveOptionalAuth(requestWith(other.sessionId)));

  await changeCurrentUserPassword({
    userId: 1, sessionId: current.sessionId, currentPassword: "first-password", nextPassword: "second-password",
  });

  assert.equal(await resolveOptionalAuth(requestWith(other.sessionId)), null);
  assert.ok(await resolveOptionalAuth(requestWith(current.sessionId)));
});

test("a session from before password marks has to sign in again", async () => {
  installAccount();
  const { sessionId } = await loginUser({ email: "a@b.test", password: "first-password" });
  await updateUserSession(sessionId, { passwordMark: undefined });
  assert.equal(await resolveOptionalAuth(requestWith(sessionId)), null);
});

test("a wrong password does not reveal that an account is blocked", async () => {
  installAccount("blocked");
  await assert.rejects(loginUser({ email: "a@b.test", password: "wrong" }), (error) => error.status === 401);
});

test("the eleventh attempt in the window is refused, then allowed after it", () => {
  let time = 0;
  const throttle = createLoginThrottle({ now: () => time });
  const results = Array.from({ length: 11 }, () => throttle.consume("ip|a@b.test"));
  assert.deepEqual(results, [...Array(10).fill(true), false]);
  assert.equal(throttle.consume("other-ip|a@b.test"), true);
  time = 15 * 60 * 1000;
  assert.equal(throttle.consume("ip|a@b.test"), true);
  throttle.clear("ip|a@b.test");
  assert.equal(throttle.consume("ip|a@b.test"), true);
});

test("sign-up input that the users table cannot hold is a 4xx, not a server error", async () => {
  const calls = installFakeDb((sql) => (/INSERT INTO users/.test(sql) ? [{ insertId: 7 }] : [[]]));
  const base = { email: "new@b.test", password: "long-enough", nickname: "nick" };

  for (const email of ["no-at-sign", `${"x".repeat(200)}@b.test`]) {
    await assert.rejects(registerUser({ ...base, email }), (error) => error.status === 400);
  }
  await registerUser({ ...base, nickname: "가".repeat(60) });
  assert.equal([...calls.find((call) => /INSERT INTO users/.test(call.sql)).params[1]].length, 30);

  installFakeDb((sql) => {
    if (/INSERT INTO users/.test(sql)) throw Object.assign(new Error("dup"), { code: "ER_DUP_ENTRY" });
    return [[]];
  });
  await assert.rejects(registerUser(base), (error) => error.status === 409);
});
