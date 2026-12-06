import assert from "node:assert/strict";
import { test } from "node:test";
import { loadEnv } from "./helpers/loadEnv.js";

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

test("review6: whitespace-only required variables count as missing", async () => {
  for (const name of ["MYSQL_HOST", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE"]) {
    await assert.rejects(loadEnv({ [name]: "   " }), new RegExp(`Missing required environment variable: ${name}`));
  }
});

test("review5: YT_DLP_PATH is read into env config, blank counts as unset", async () => {
  assert.equal((await loadEnv({ YT_DLP_PATH: "  " })).ytDlp.path, undefined);
  assert.equal((await loadEnv({ YT_DLP_PATH: undefined })).ytDlp.path, undefined);
  assert.equal((await loadEnv({ YT_DLP_PATH: " /opt/yt-dlp " })).ytDlp.path, "/opt/yt-dlp");
});

test("review9: env.js skips apps/api/.env when TRIPFLOW_SKIP_DOTENV=1", async () => {
  const dotenv = (await import("dotenv")).default;
  const original = dotenv.config;
  let loads = 0;
  dotenv.config = () => {
    loads += 1;
    return { parsed: {} };
  };

  try {
    await loadEnv({ TRIPFLOW_SKIP_DOTENV: "1" });
    assert.equal(loads, 0);

    await loadEnv({ TRIPFLOW_SKIP_DOTENV: undefined });
    assert.equal(loads, 1);
  } finally {
    dotenv.config = original;
  }
});
