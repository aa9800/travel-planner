import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import { installFakeDb } from "./helpers/fakeDb.js";

const { loginUser } = await import("../src/modules/auth/auth.service.js");

const passwordHash = await bcrypt.hash("correct-password", 4);

function userRow(status) {
  return {
    id: 1,
    email: "user@example.com",
    nickname: "user",
    provider: "local",
    status,
    role: "user",
    last_login_at: null,
    created_at: null,
    updated_at: null,
    password_hash: passwordHash,
  };
}

function installUser(status) {
  return installFakeDb((sql) => (/FROM users/.test(sql) ? [[userRow(status)]] : [[]]));
}

// users.status is ENUM(active, blocked, deleted); the others guard against legacy or bad values.
for (const status of ["blocked", "deleted", "suspended", "pending"]) {
  test(`item8: loginUser refuses a ${status} account even with the right password`, async () => {
    const calls = installUser(status);

    await assert.rejects(
      loginUser({ email: "user@example.com", password: "correct-password" }),
      (error) => error.status === 403,
    );
    assert.ok(!calls.some((c) => /last_login_at\s*=/.test(c.sql)), "must not record a login");
  });
}

test("item8: loginUser lets an active account in", async () => {
  installUser("active");

  const result = await loginUser({ email: "user@example.com", password: "correct-password" });

  assert.equal(result.user.status, "active");
  assert.ok(result.sessionId);
});
