import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnv } from "./helpers/loadEnv.js";

const { env } = await import("../src/config/env.js");
const { setSessionCookie, clearSessionCookie } = await import("../src/modules/auth/auth.cookies.js");
const { createApp } = await import("../src/app.js");

function fakeRes() {
  const calls = [];
  return {
    calls,
    cookie: (...args) => calls.push(["cookie", ...args]),
    clearCookie: (...args) => calls.push(["clearCookie", ...args]),
  };
}

test("item9: COOKIE_SECURE defaults to true in production and false otherwise", async () => {
  assert.equal((await loadEnv({ NODE_ENV: "production", COOKIE_SECURE: undefined })).cookie.secure, true);
  assert.equal((await loadEnv({ NODE_ENV: "production", COOKIE_SECURE: "" })).cookie.secure, true);
  assert.equal((await loadEnv({ NODE_ENV: "development", COOKIE_SECURE: undefined })).cookie.secure, false);
  assert.equal((await loadEnv({ NODE_ENV: undefined, COOKIE_SECURE: undefined })).cookie.secure, false);
});

test("item9: COOKIE_SECURE overrides the NODE_ENV default", async () => {
  assert.equal((await loadEnv({ NODE_ENV: "production", COOKIE_SECURE: "false" })).cookie.secure, false);
  assert.equal((await loadEnv({ NODE_ENV: "development", COOKIE_SECURE: "true" })).cookie.secure, true);
  assert.equal((await loadEnv({ NODE_ENV: "development", COOKIE_SECURE: "1" })).cookie.secure, true);
});

test("item9: TRUST_PROXY flag is read from env", async () => {
  assert.equal((await loadEnv({ TRUST_PROXY: "true" })).trustProxy, true);
  assert.equal((await loadEnv({ TRUST_PROXY: undefined })).trustProxy, false);
});

test("item9: session cookie set and clear use env.cookie.secure", () => {
  const original = env.cookie?.secure;

  try {
    for (const secure of [true, false]) {
      env.cookie = { ...env.cookie, secure };
      const res = fakeRes();
      setSessionCookie(res, "sid", 60);
      clearSessionCookie(res);

      assert.equal(res.calls[0][3].secure, secure);
      assert.equal(res.calls[1][2].secure, secure);
    }
  } finally {
    env.cookie = { ...env.cookie, secure: original };
  }
});

test("item9: createApp trusts one proxy hop only when TRUST_PROXY is on", () => {
  const original = env.trustProxy;

  try {
    env.trustProxy = true;
    assert.equal(createApp().get("trust proxy"), 1);

    env.trustProxy = false;
    assert.equal(createApp().get("trust proxy"), false);
  } finally {
    env.trustProxy = original;
  }
});
