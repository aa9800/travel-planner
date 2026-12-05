import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";

let loadCount = 0;

// Loads a fresh copy of env.js with the given variables (undefined deletes one).
async function loadEnv(vars) {
  const saved = {};
  for (const [name, value] of Object.entries(vars)) {
    saved[name] = process.env[name];
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }

  try {
    loadCount += 1;
    return (await import(`../src/config/env.js?load=${loadCount}`)).env;
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

test("item5: empty or blank variables fall back to defaults", async () => {
  const env = await loadEnv({
    PORT: "",
    MYSQL_PORT: "  ",
    SESSION_TTL_SECONDS: "",
    SESSION_DEFAULT_TTL_SECONDS: "",
    SESSION_REMEMBER_TTL_SECONDS: "",
    SESSION_COOKIE_NAME: "",
    SESSION_STORE: "",
    CLIENT_ORIGIN: "",
    REDIS_URL: "",
    GEMINI_MODEL: "",
  });

  assert.equal(env.port, 4000);
  assert.equal(env.mysql.port, 3306);
  assert.equal(env.session.ttlSeconds, 60 * 60 * 24 * 7);
  assert.equal(env.session.defaultTtlSeconds, 60 * 60 * 24 * 7);
  assert.equal(env.session.rememberTtlSeconds, 60 * 60 * 24 * 30);
  assert.equal(env.session.cookieName, "tm_session");
  assert.equal(env.session.store, "memory");
  assert.equal(env.clientOrigin, "http://127.0.0.1:5173");
  assert.equal(env.redis.url, "redis://127.0.0.1:6379");
  assert.equal(env.gemini.model, "gemini-2.5-flash");
});

test("item5: SESSION_DEFAULT_TTL_SECONDS falls back to SESSION_TTL_SECONDS when blank", async () => {
  const env = await loadEnv({ SESSION_TTL_SECONDS: "3600", SESSION_DEFAULT_TTL_SECONDS: " " });

  assert.equal(env.session.defaultTtlSeconds, 3600);
});

test("item5: set values still win", async () => {
  const env = await loadEnv({ PORT: "5000", GEMINI_MODEL: "gemini-x" });

  assert.equal(env.port, 5000);
  assert.equal(env.gemini.model, "gemini-x");
});
