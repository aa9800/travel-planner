import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { installFakeDb } from "./helpers/fakeDb.js";
import { listen } from "./helpers/httpApp.js";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { createUserSession } = await import("../src/modules/auth/session.store.js");
const { analyzeYoutubeVideo, aiLabRuntime } = await import("../src/modules/ai-lab/aiLab.service.js");
const { saveExtractedPlaces } = await import("../src/modules/ai-lab/aiLab.repository.js");

const here = dirname(fileURLToPath(import.meta.url));
const webSrc = join(here, "..", "..", "web", "src");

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

test("M15: analyzeYoutubeVideo returns unverified candidates when map validation fails or is unavailable without inserting places or (0,0) rows", async () => {
  env.kakao.restApiKey = "test-kakao-key";
  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: ID,
      title: "제주 여행",
      subtitles: { ko: [{ ext: "json3", url: "https://subs.example/ko.json3" }] },
      chapters: [{ title: "01. 성산일출봉" }],
    }),
  });
  globalThis.fetch = async (url) => {
    if (String(url) === "https://subs.example/ko.json3") {
      return {
        ok: true,
        json: async () => ({
          events: [{ segs: [{ utf8: "함덕해수욕장에 갔다가 비자림에 들렀어요." }] }],
        }),
      };
    }
    // Map provider fails with 500
    return { ok: false, status: 500, json: async () => ({}) };
  };

  const calls = installFakeDb((sql) => {
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 101 }]];
    }
    return [[]];
  });

  const result = await analyzeYoutubeVideo({ userId: 42, youtubeUrl: CANONICAL });
  const places = result.extraction.places;
  assert.ok(places.length >= 2, `expected unverified candidates returned, got ${JSON.stringify(places)}`);

  const names = places.map((p) => p.name);
  assert.ok(names.includes("성산일출봉"));
  assert.ok(names.includes("함덕해수욕장"));
  for (const place of places) {
    assert.equal(place.locationStatus, "unverified");
    assert.equal(place.locationVerified, false);
    assert.equal(place.lat, null);
    assert.equal(place.lng, null);
    assert.equal(place.placeId, null);
    assert.equal(place.isSaved, false);
  }

  assert.equal(
    calls.some((c) => /INSERT INTO places/.test(c.sql)),
    false,
    "must not insert unverified candidates into public places table",
  );
  assert.equal(
    calls.some((c) => /INSERT INTO video_extracted_places/.test(c.sql)),
    false,
    "must not insert unverified candidates into video_extracted_places",
  );
});

test("M15: saveExtractedPlaces refuses candidates without valid coordinates or with (0,0)", async () => {
  const calls = installFakeDb(() => [[]]);

  const savedResult = await saveExtractedPlaces(1, [
    { name: "좌표없음", address: "", lat: null, lng: null },
    { name: "영점좌표", address: "", lat: 0, lng: 0 },
  ]);

  assert.deepEqual(savedResult, []);
  assert.equal(calls.some((c) => /INSERT INTO places/.test(c.sql)), false);
  assert.equal(calls.some((c) => /INSERT INTO video_extracted_places/.test(c.sql)), false);
});

test("M15 HTTP: /api/place-extraction/extract exposes unverified candidates in overview and refuses saving unverified ids", async () => {
  const prevFetch = saved.fetch;
  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: ID,
      title: "제주 브이로그",
      subtitles: { ko: [{ ext: "json3", url: "https://subs.example/ko.json3" }] },
    }),
  });
  globalThis.fetch = async (url, init) => {
    if (String(url) === "https://subs.example/ko.json3") {
      return {
        ok: true,
        json: async () => ({
          events: [{ segs: [{ utf8: "경복궁에 갔다가 남산타워에 올라갔어요." }] }],
        }),
      };
    }
    return prevFetch(url, init);
  };

  const calls = installFakeDb((sql) => {
    if (/FROM users\s+WHERE id = \?/.test(sql)) {
      return [[{ id: 42, status: "active", role: "user" }]];
    }
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 55 }]];
    }
    if (/FROM video_extractions\s+WHERE user_id = \?/.test(sql)) {
      return [[{
        id: 55,
        youtube_url: CANONICAL,
        video_title: "제주 브이로그",
        status: "completed",
        requested_at: "2026-12-07T00:00:00.000Z",
        completed_at: "2026-12-07T00:00:01.000Z",
      }]];
    }
    return [[]];
  });

  const session = await createUserSession({
    id: 42,
    email: "m15@example.com",
    nickname: "m15",
    provider: "local",
    status: "active",
  });
  const cookie = `${env.session.cookieName}=${session.id}`;
  const { baseUrl, close } = await listen(createApp());

  try {
    const extractRes = await prevFetch(`${baseUrl}/api/place-extraction/extract`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ youtubeUrl: CANONICAL, travelRegion: "korea" }),
    });
    assert.equal(extractRes.status, 201);
    const body = await extractRes.json();
    assert.ok(body.extraction.places.length >= 2);
    assert.equal(body.extraction.places[0].locationStatus, "unverified");
    assert.equal(body.overview.extractions[0].places.length, body.extraction.places.length);
    assert.equal(body.overview.extractions[0].places[0].locationStatus, "unverified");

    const saveRes = await prevFetch(
      `${baseUrl}/api/place-extraction/places/${encodeURIComponent(body.extraction.places[0].id)}/save`,
      {
        method: "POST",
        headers: { cookie },
      },
    );
    assert.equal(saveRes.status, 404);
    assert.equal(
      calls.some((c) => /UPDATE video_extracted_places/.test(c.sql)),
      false,
    );
  } finally {
    await close();
  }
});

test("M15 web: AiLabPage and i18n keys show unverified status and block saving without coordinates", async () => {
  const statusModulePath = join(webSrc, "lib", "aiLabPlaceStatus.ts");
  assert.ok(existsSync(statusModulePath), "aiLabPlaceStatus.ts must exist");
  const transpiled = ts.transpileModule(readFileSync(statusModulePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { isExtractedPlaceVerified, preserveUnverifiedPlaces } = await import(
    `data:text/javascript;base64,${Buffer.from(transpiled, "utf8").toString("base64")}`
  );

  assert.equal(
    isExtractedPlaceVerified({ placeId: null, lat: null, lng: null, locationStatus: "unverified", locationVerified: false }),
    false,
  );
  assert.equal(isExtractedPlaceVerified({ placeId: "1", lat: 0, lng: 0 }), false);
  assert.equal(
    isExtractedPlaceVerified({ placeId: "1", lat: 37.56, lng: 126.97, locationStatus: "verified", locationVerified: true }),
    true,
  );

  const merged = preserveUnverifiedPlaces(
    [{
      id: "55",
      youtubeUrl: CANONICAL,
      videoTitle: "V",
      status: "completed",
      requestedAt: "2026-12-07T00:00:00Z",
      completedAt: "2026-12-07T00:00:01Z",
      places: [
        { id: "10", placeId: "20", name: "경복궁", address: "서울", lat: 37.57, lng: 126.97, confidenceScore: 0.9, isSaved: false },
        { id: "unverified-55-1", placeId: null, name: "비자림", address: "", lat: null, lng: null, confidenceScore: 0.8, isSaved: false, locationStatus: "unverified", locationVerified: false },
      ],
    }],
    [{
      id: "55",
      youtubeUrl: CANONICAL,
      videoTitle: "V",
      status: "completed",
      requestedAt: "2026-12-07T00:00:00Z",
      completedAt: "2026-12-07T00:00:01Z",
      places: [
        { id: "10", placeId: "20", name: "경복궁", address: "서울", lat: 37.57, lng: 126.97, confidenceScore: 0.9, isSaved: true },
      ],
    }],
  );
  assert.equal(merged[0].places.length, 2);
  assert.equal(merged[0].places[0].isSaved, true);
  assert.equal(merged[0].places[1].name, "비자림");

  const koSource = readFileSync(join(webSrc, "i18n", "ko.ts"), "utf8");
  const enSource = readFileSync(join(webSrc, "i18n", "en.ts"), "utf8");
  const pageSource = readFileSync(join(webSrc, "pages", "AiLabPage.tsx"), "utf8");
  for (const key of [
    "extract.locationUnverified",
    "extract.locationUnverifiedHint",
    "extract.cannotSaveUnverified",
  ]) {
    assert.ok(koSource.includes(`"${key}"`), `ko.ts must define ${key}`);
    assert.ok(enSource.includes(`"${key}"`), `en.ts must define ${key}`);
  }
  assert.match(pageSource, /isExtractedPlaceVerified/);
  assert.match(pageSource, /extract\.locationUnverified/);
  assert.match(pageSource, /extract\.locationUnverifiedHint/);
});

test("G8: analyzeYoutubeVideo still includes unverified candidates even when 8 verified places are saved", async () => {
  const prevKakao = env.kakao.restApiKey;
  env.kakao.restApiKey = "test-kakao-key";

  const verifiedNames = [
    "경복궁",
    "덕수궁",
    "남산타워",
    "함덕해수욕장",
    "성산일출봉",
    "황리단길",
    "수원화성",
    "설악산",
  ];
  const unverifiedNames = ["미확인명소숲", "없는장소공원"];

  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: ID,
      title: "한국 여행 10곳",
      chapters: [...verifiedNames, ...unverifiedNames].map((title, idx) => ({
        title: `${String(idx + 1).padStart(2, "0")}. ${title}`,
      })),
      subtitles: { ko: [{ ext: "json3", url: "https://subs.example/g8.json3" }] },
    }),
  });

  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr === "https://subs.example/g8.json3") {
      return {
        ok: true,
        json: async () => ({
          events: [{ segs: [{ utf8: "오늘 10곳을 다녀왔어요." }] }],
        }),
      };
    }
    if (urlStr.includes("dapi.kakao.com/v2/local/search/keyword.json")) {
      const parsed = new URL(urlStr);
      const query = parsed.searchParams.get("query") ?? "";
      const matchedIndex = verifiedNames.findIndex((name) => query.includes(name));
      if (matchedIndex >= 0) {
        return {
          ok: true,
          json: async () => ({
            documents: [
              {
                id: `kakao-${matchedIndex + 1}`,
                place_name: verifiedNames[matchedIndex],
                road_address_name: `서울 중구 테스트로 ${matchedIndex + 1}`,
                address_name: `서울 중구 테스트동 ${matchedIndex + 1}`,
                category_group_name: "관광명소",
                x: String(127.0 + matchedIndex * 0.01),
                y: String(37.5 + matchedIndex * 0.01),
                place_url: `https://place.map.kakao.com/${matchedIndex + 1}`,
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ documents: [] }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  let nextPlaceId = 100;
  let nextExtractedId = 500;
  installFakeDb((sql) => {
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 88 }]];
    }
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM places/.test(sql)) {
      return [[{ nextId: ++nextPlaceId }]];
    }
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extracted_places/.test(sql)) {
      return [[{ nextId: ++nextExtractedId }]];
    }
    return [[]];
  });

  try {
    const result = await analyzeYoutubeVideo({
      userId: 42,
      youtubeUrl: CANONICAL,
      travelRegion: "korea",
    });

    const verified = result.extraction.places.filter((p) => p.locationStatus !== "unverified");
    const unverified = result.extraction.places.filter((p) => p.locationStatus === "unverified");

    assert.equal(verified.length, 8, "should still save 8 verified places");
    assert.deepEqual(
      unverified.map((p) => p.name),
      unverifiedNames,
      "unverified candidates must still be returned even when 8 verified places exist",
    );
  } finally {
    env.kakao.restApiKey = prevKakao;
  }
});

test("travelRegion provider routing: korea uses Kakao first and overseas uses Google without falling back to Kakao", async () => {
  env.kakao.restApiKey = "test-kakao-key";
  env.googleMaps.serverApiKey = "test-google-key";

  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: ID,
      title: "Shibuya Tokyo Walk",
      chapters: [{ title: "01. Shibuya Crossing" }],
      subtitles: { en: [{ ext: "json3", url: "https://subs.example/en.json3" }] },
    }),
  });

  const requestedHosts = [];
  const googleBodies = [];
  globalThis.fetch = async (url, init) => {
    const urlStr = String(url);
    if (urlStr === "https://subs.example/en.json3") {
      return {
        ok: true,
        json: async () => ({
          events: [{ segs: [{ utf8: "We walked around Shibuya Crossing." }] }],
        }),
      };
    }
    requestedHosts.push(new URL(urlStr).hostname);
    if (urlStr.includes("places.googleapis.com")) {
      googleBodies.push(JSON.parse(init?.body ?? "{}"));
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (urlStr.includes("maps.googleapis.com")) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (urlStr.includes("dapi.kakao.com")) {
      return {
        ok: true,
        json: async () => ({
          documents: [{
            id: "kakao-1",
            place_name: "시부야 크로싱 카페",
            address_name: "서울 마포구",
            x: "126.92",
            y: "37.55",
          }],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  installFakeDb((sql) => {
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 91 }]];
    }
    return [[]];
  });

  const japanResult = await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: CANONICAL,
    travelRegion: "japan",
  });

  assert.ok(googleBodies.some((b) => b.regionCode === "JP"), "japan must query Google Places with regionCode JP");
  assert.ok(
    !requestedHosts.includes("dapi.kakao.com"),
    `overseas travelRegion='japan' must never fall back to Kakao, got hosts: ${JSON.stringify(requestedHosts)}`,
  );
  assert.equal(japanResult.extraction.places[0].locationStatus, "unverified");

  requestedHosts.length = 0;
  await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: CANONICAL,
    travelRegion: "korea",
  });
  assert.equal(requestedHosts[0], "dapi.kakao.com", "travelRegion='korea' must query Kakao first");
});

test("F4 travelRegion fallback: korea falls back to Google(KR) when Kakao throws, while overseas never calls Kakao", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalKakaoKey = env.kakao.restApiKey;
  const originalGoogleKey = env.googleMaps.serverApiKey;
  t.after(() => {
    globalThis.fetch = originalFetch;
    env.kakao.restApiKey = originalKakaoKey;
    env.googleMaps.serverApiKey = originalGoogleKey;
  });

  env.kakao.restApiKey = "fake-kakao-key";
  env.googleMaps.serverApiKey = "fake-google-key";

  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: ID,
      title: "Seoul Cafe Guide",
      description: "Visiting Seongsu Cafe Street.",
      chapters: [{ title: "01. 성수동 카페거리" }],
    }),
  });

  const requestedHosts = [];
  const googleBodies = [];
  let nextPlaceId = 500;
  globalThis.fetch = async (url, init) => {
    const urlStr = String(url);
    requestedHosts.push(new URL(urlStr).hostname);
    if (urlStr.includes("dapi.kakao.com")) {
      throw new Error("Kakao API network timeout");
    }
    if (urlStr.includes("places.googleapis.com")) {
      const body = JSON.parse(init?.body ?? "{}");
      googleBodies.push(body);
      if (body.regionCode === "KR") {
        return {
          ok: true,
          json: async () => ({
            places: [{
              id: "google-kr-1",
              displayName: { text: "성수동 카페거리" },
              formattedAddress: "서울 성동구 성수동2가",
              location: { latitude: 37.5446, longitude: 127.056 },
            }],
          }),
        };
      }
      return { ok: false, status: 500, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  installFakeDb((sql) => {
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 92 }]];
    }
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM places/.test(sql)) {
      nextPlaceId += 1;
      return [[{ nextId: nextPlaceId }]];
    }
    return [[]];
  });

  const koreaResult = await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: CANONICAL,
    travelRegion: "korea",
  });

  assert.ok(requestedHosts.includes("dapi.kakao.com"), "korea must attempt Kakao first");
  assert.ok(
    googleBodies.some((b) => b.regionCode === "KR"),
    "korea must fall back to Google Places with regionCode KR when Kakao throws",
  );
  assert.equal(koreaResult.extraction.places[0].locationStatus, "verified");
  assert.equal(koreaResult.extraction.places[0].lat, 37.5446);

  requestedHosts.length = 0;
  googleBodies.length = 0;
  const japanResult = await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: CANONICAL,
    travelRegion: "japan",
  });

  assert.ok(
    !requestedHosts.includes("dapi.kakao.com"),
    "overseas travelRegion='japan' must never call Kakao",
  );
  assert.ok(googleBodies.some((b) => b.regionCode === "JP"), "japan must query Google Places with regionCode JP");
  assert.equal(japanResult.extraction.places[0].locationStatus, "unverified");
});
