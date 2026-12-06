import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { env } = await import("../src/config/env.js");
const { analyzeYoutubeVideo, aiLabRuntime } = await import("../src/modules/ai-lab/aiLab.service.js");
const { saveExtractedPlaces } = await import("../src/modules/ai-lab/aiLab.repository.js");

const ID = "dQw4w9WgXcQ";
const CANONICAL = `https://www.youtube.com/watch?v=${ID}`;

let saved;

beforeEach(() => {
  saved = {
    execFile: aiLabRuntime.execFile,
    fetch: globalThis.fetch,
    consoleError: console.error,
    ytDlp: env.ytDlp,
    keys: [env.gemini.apiKey, env.kakao.restApiKey, env.googleMaps.serverApiKey],
  };
  // No provider keys: the pipeline never calls an external API in these tests.
  env.gemini.apiKey = "";
  env.kakao.restApiKey = "";
  env.googleMaps.serverApiKey = "";
});

afterEach(() => {
  aiLabRuntime.execFile = saved.execFile;
  globalThis.fetch = saved.fetch;
  console.error = saved.consoleError;
  env.ytDlp = saved.ytDlp;
  [env.gemini.apiKey, env.kakao.restApiKey, env.googleMaps.serverApiKey] = saved.keys;
});

function ytDlpOutput() {
  return JSON.stringify({
    id: ID,
    title: "Video",
    subtitles: { ko: [{ ext: "json3", url: "https://subs.example/ko.json3" }] },
  });
}

function stubSubtitleFetch() {
  globalThis.fetch = async (url) => {
    assert.equal(String(url), "https://subs.example/ko.json3", "only the subtitle track is fetched");
    return { ok: true, json: async () => ({ events: [{ segs: [{ utf8: "hello" }] }] }) };
  };
}

test("review5: stores and returns the canonical watch URL, not the raw user URL", async () => {
  const execCalls = [];
  aiLabRuntime.execFile = async (file, args, options) => {
    execCalls.push({ file, args, options });
    return { stdout: ytDlpOutput() };
  };
  stubSubtitleFetch();
  const calls = installFakeDb(() => [[]]);

  const result = await analyzeYoutubeVideo({ userId: 42, youtubeUrl: `https://youtu.be/${ID}?si=tracking123` });

  const insert = calls.find((c) => /INSERT INTO video_extractions/.test(c.sql));
  assert.equal(insert.params[2], CANONICAL);
  assert.equal(result.extraction.youtubeUrl, CANONICAL);
  assert.equal(execCalls[0].options.timeout, 30_000);
});

test("review5: yt-dlp path comes from env config and non-ENOENT failures are logged", async () => {
  env.ytDlp = { path: "/custom/yt-dlp" };
  const tried = [];
  aiLabRuntime.execFile = async (file) => {
    tried.push(file);
    if (tried.length === 1) {
      const error = new Error("spawn ETIMEDOUT");
      error.code = "ETIMEDOUT";
      throw error;
    }
    if (tried.length === 2) {
      const error = new Error("spawn yt-dlp ENOENT");
      error.code = "ENOENT";
      throw error;
    }
    return { stdout: ytDlpOutput() };
  };
  const logged = [];
  console.error = (...args) => logged.push(args);
  stubSubtitleFetch();
  installFakeDb(() => [[]]);

  await analyzeYoutubeVideo({ userId: 42, youtubeUrl: CANONICAL });

  assert.equal(tried[0], "/custom/yt-dlp");
  assert.equal(logged.length, 1, "ETIMEDOUT logged, ENOENT not");
  assert.ok(logged[0].some((arg) => String(arg?.message ?? arg).includes("ETIMEDOUT")));
});

test("review5: saved AI places drop URLs over 255 chars instead of truncating", async () => {
  const longUrl = `https://example.com/${"a".repeat(300)}`;
  const calls = installFakeDb(() => [[]]);

  await saveExtractedPlaces(1, [
    { name: "Cafe", address: "addr", lat: 1, lng: 2, websiteUrl: longUrl, providerUrl: "https://map.example/p" },
  ]);

  const insert = calls.find((c) => /INSERT INTO places/.test(c.sql));
  assert.ok(!insert.params.includes(longUrl));
  assert.ok(!insert.params.some((value) => typeof value === "string" && value.startsWith("https://example.com/")));
  assert.ok(insert.params.includes("https://map.example/p"));
});

test("review6: AI extraction only reuses public place rows, never another user's private place", async () => {
  const calls = installFakeDb(() => [[]]);

  await saveExtractedPlaces(1, [{ name: "Cafe", address: "addr", lat: 1, lng: 2 }]);

  const lookup = calls.find((c) => /FROM places/.test(c.sql) && /WHERE name = \?/.test(c.sql));
  assert.ok(lookup, "existing-place lookup ran");
  assert.match(lookup.sql, /source_type IN \(/);
  assert.ok(lookup.params.includes("seed") && lookup.params.includes("ai-lab"));
});
