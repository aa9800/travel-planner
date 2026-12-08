import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { env } from "../src/config/env.js";
import {
  API_USAGE_CAP_SPECS,
  consumeApiDailyQuota,
  createApiUsageCap,
  getDailyCap,
  getPacificDateKey,
  resetApiUsageCapState,
} from "../src/lib/apiUsageCap.js";
import { aiLabRuntime, analyzeYoutubeVideo } from "../src/modules/ai-lab/aiLab.service.js";
import { optimizeTripRoute } from "../src/modules/trips/trips.optimizer.js";
import { installFakeDb } from "./helpers/fakeDb.js";
import { loadEnv } from "./helpers/loadEnv.js";

test("apiUsageCap: defaults stay within monthly free limit / 31 and env overrides cannot raise above ceiling", async () => {
  assert.equal(getDailyCap("places", undefined), 150);
  assert.equal(getDailyCap("geocoding", undefined), 300);
  assert.equal(getDailyCap("routes", undefined), 150);
  assert.equal(getDailyCap("gemini", undefined), 200);

  for (const [service, spec] of Object.entries(API_USAGE_CAP_SPECS)) {
    const ceiling = Math.floor(spec.monthlyFreeLimit / 31);
    assert.ok(
      spec.defaultDailyCap <= ceiling,
      `${service} default (${spec.defaultDailyCap}) must not exceed floor(monthlyFreeLimit/31) (${ceiling})`,
    );
    assert.equal(
      getDailyCap(service, "999999"),
      ceiling,
      `${service} cap raised via env must be clamped to ${ceiling}`,
    );
  }

  assert.equal(getDailyCap("places", "50"), 50);
  assert.equal(getDailyCap("geocoding", "0"), 0);
  assert.equal(getDailyCap("routes", "-10"), 0);
  assert.equal(getDailyCap("gemini", "not-a-number"), 200);
  assert.equal(getDailyCap("places", "   "), 150);

  const loaded = await loadEnv({
    API_DAILY_CAP_PLACES: "999",
    API_DAILY_CAP_GEOCODING: "120",
    API_DAILY_CAP_ROUTES: "999",
    API_DAILY_CAP_GEMINI: "999",
  });
  assert.equal(getDailyCap("places", loaded.apiDailyCap.places), Math.floor(5000 / 31));
  assert.equal(getDailyCap("geocoding", loaded.apiDailyCap.geocoding), 120);
  assert.equal(getDailyCap("routes", loaded.apiDailyCap.routes), Math.floor(5000 / 31));
  assert.equal(getDailyCap("gemini", loaded.apiDailyCap.gemini), 200);
});

test("apiUsageCap: resets at US Pacific midnight across PST and PDT boundaries", async () => {
  // PST (UTC-8): 2026-01-15T07:59:59Z is 2026-01-14 23:59:59 PST; 08:00:00Z is 2026-01-15 00:00:00 PST.
  assert.equal(getPacificDateKey(new Date("2026-01-15T07:59:59Z")), "2026-01-14");
  assert.equal(getPacificDateKey(new Date("2026-01-15T08:00:00Z")), "2026-01-15");

  // PDT (UTC-7): 2026-07-15T06:59:59Z is 2026-07-14 23:59:59 PDT; 07:00:00Z is 2026-07-15 00:00:00 PDT.
  assert.equal(getPacificDateKey(new Date("2026-07-15T06:59:59Z")), "2026-07-14");
  assert.equal(getPacificDateKey(new Date("2026-07-15T07:00:00Z")), "2026-07-15");

  let currentTime = new Date("2026-01-15T07:59:59Z");
  const cap = createApiUsageCap({
    now: () => currentTime,
    getCap: () => 1,
    isRedisEnabled: () => false,
  });

  const first = await cap.consume("places");
  assert.equal(first.allowed, true);
  assert.equal(first.dateKey, "2026-01-14");

  const blocked = await cap.consume("places");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.dateKey, "2026-01-14");

  currentTime = new Date("2026-01-15T08:00:00Z");
  const afterMidnight = await cap.consume("places");
  assert.equal(afterMidnight.allowed, true);
  assert.equal(afterMidnight.dateKey, "2026-01-15");
});

test("apiUsageCap: counts in process memory when REDIS_URL is not configured and blocks at cap", async () => {
  const cap = createApiUsageCap({
    now: () => new Date("2026-03-01T18:00:00Z"),
    getCap: () => 2,
    isRedisEnabled: () => false,
  });

  const r1 = await cap.consume("routes");
  const r2 = await cap.consume("routes");
  const r3 = await cap.consume("routes");

  assert.equal(r1.allowed, true);
  assert.equal(r1.backend, "memory");
  assert.equal(r1.count, 1);

  assert.equal(r2.allowed, true);
  assert.equal(r2.count, 2);

  assert.equal(r3.allowed, false);
  assert.equal(r3.backend, "memory");
});

test("apiUsageCap: uses Redis INCR and EXPIRE when REDIS_URL is configured", async () => {
  const store = new Map();
  const expirations = new Map();
  const fakeRedis = {
    async incr(key) {
      const next = (store.get(key) ?? 0) + 1;
      store.set(key, next);
      return next;
    },
    async expire(key, seconds) {
      expirations.set(key, seconds);
      return 1;
    },
  };

  const cap = createApiUsageCap({
    now: () => new Date("2026-03-01T18:00:00Z"),
    getCap: () => 2,
    isRedisEnabled: () => true,
    getRedisClient: async () => fakeRedis,
  });

  const r1 = await cap.consume("geocoding");
  const r2 = await cap.consume("geocoding");
  const r3 = await cap.consume("geocoding");

  assert.equal(r1.allowed, true);
  assert.equal(r1.backend, "redis");
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.equal(r3.backend, "redis");

  const key = "api_usage_cap:geocoding:2026-03-01";
  assert.equal(store.get(key), 3);
  assert.ok((expirations.get(key) ?? 0) >= 86400, "Redis key must have expiration set");
});

test("apiUsageCap integration: Gemini, Places, and Geocoding go through common cap, count failed HTTP calls, and skip fetch when capped", async (t) => {
  const origFetch = globalThis.fetch;
  const origExecFile = aiLabRuntime.execFile;
  const origGeminiKey = env.gemini.apiKey;
  const origGoogleKey = env.googleMaps.serverApiKey;
  const origKakaoKey = env.kakao.restApiKey;
  const origCaps = { ...env.apiDailyCap };

  t.after(() => {
    globalThis.fetch = origFetch;
    aiLabRuntime.execFile = origExecFile;
    env.gemini.apiKey = origGeminiKey;
    env.googleMaps.serverApiKey = origGoogleKey;
    env.kakao.restApiKey = origKakaoKey;
    env.apiDailyCap = origCaps;
    resetApiUsageCapState();
  });

  resetApiUsageCapState();
  env.gemini.apiKey = "fake-gemini-key";
  env.googleMaps.serverApiKey = "fake-google-key";
  env.kakao.restApiKey = "";
  env.apiDailyCap = {
    places: "1",
    geocoding: "1",
    routes: "1",
    gemini: "1",
  };

  aiLabRuntime.execFile = async () => ({
    stdout: JSON.stringify({
      id: "dQw4w9WgXcQ",
      title: "Tokyo Guide",
      chapters: [{ title: "01. Tokyo Tower" }, { title: "02. Shibuya Park" }],
      subtitles: { en: [{ ext: "json3", url: "https://subs.example/en.json3" }] },
    }),
  });

  const calls = { gemini: 0, places: 0, geocoding: 0 };
  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr === "https://subs.example/en.json3") {
      return {
        ok: true,
        json: async () => ({
          events: [{ segs: [{ utf8: "We visited Tokyo Tower and Shibuya Park." }] }],
        }),
      };
    }
    if (urlStr.includes("generativelanguage.googleapis.com")) {
      calls.gemini += 1;
      // HTTP 500 error must still count as 1 usage.
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (urlStr.includes("places.googleapis.com")) {
      calls.places += 1;
      // HTTP 500 error must still count as 1 usage.
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (urlStr.includes("maps.googleapis.com/maps/api/geocode")) {
      calls.geocoding += 1;
      // HTTP 500 error must still count as 1 usage.
      return { ok: false, status: 500, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  installFakeDb((sql) => {
    if (/SELECT COALESCE\(MAX\(id\), 0\) \+ 1 AS nextId FROM video_extractions/.test(sql)) {
      return [[{ nextId: 501 }]];
    }
    return [[]];
  });

  const firstRun = await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    travelRegion: "japan",
  });

  // 2 candidates exist, but cap=1 for places & geocoding means at most 1 fetch each,
  // and failed HTTP 500 counted toward the cap.
  assert.equal(calls.gemini, 1);
  assert.equal(calls.places, 1);
  assert.equal(calls.geocoding, 1);
  assert.ok(firstRun.extraction.places.length >= 1, "falls back to heuristic unverified candidates");
  assert.ok(firstRun.extraction.places.every((p) => p.locationStatus === "unverified"));

  // Second run: all caps (1) already exhausted -> zero external paid API fetches!
  await analyzeYoutubeVideo({
    userId: 42,
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    travelRegion: "japan",
  });

  assert.equal(calls.gemini, 1, "Gemini must not be fetched after daily cap is reached");
  assert.equal(calls.places, 1, "Places must not be fetched after daily cap is reached");
  assert.equal(calls.geocoding, 1, "Geocoding must not be fetched after daily cap is reached");
});

test("apiUsageCap integration: Google Routes in trips.optimizer.js goes through common cap and falls back to heuristic without fetch when capped", async (t) => {
  const origFetch = globalThis.fetch;
  const origGoogleKey = env.googleMaps.serverApiKey;
  const origKakaoKey = env.kakao.restApiKey;
  const origCaps = { ...env.apiDailyCap };

  t.after(() => {
    globalThis.fetch = origFetch;
    env.googleMaps.serverApiKey = origGoogleKey;
    env.kakao.restApiKey = origKakaoKey;
    env.apiDailyCap = origCaps;
    resetApiUsageCapState();
  });

  resetApiUsageCapState();
  env.googleMaps.serverApiKey = "fake-google-key";
  env.kakao.restApiKey = "";
  env.apiDailyCap = {
    ...env.apiDailyCap,
    routes: "1",
  };

  let routesFetches = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("routes.googleapis.com")) {
      routesFetches += 1;
      return { ok: false, status: 500, text: async () => "error" };
    }
    return { ok: false, status: 404, text: async () => "" };
  };

  const stops = [
    {
      id: 901,
      trip_day_id: 91,
      day_number: 1,
      arrival_time: "09:00:00",
      leave_time: "10:00:00",
      stay_minutes: 60,
      transport_type: "car",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Tokyo Tower",
      address: "Tokyo",
      lat: 35.6586,
      lng: 139.7454,
    },
    {
      id: 902,
      trip_day_id: 91,
      day_number: 1,
      arrival_time: "11:00:00",
      leave_time: "12:00:00",
      stay_minutes: 60,
      transport_type: "car",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Sensoji",
      address: "Tokyo",
      lat: 35.7148,
      lng: 139.7967,
    },
    {
      id: 903,
      trip_day_id: 91,
      day_number: 1,
      arrival_time: "13:00:00",
      leave_time: "14:00:00",
      stay_minutes: 60,
      transport_type: "car",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Shibuya",
      address: "Tokyo",
      lat: 35.6595,
      lng: 139.7004,
    },
  ];

  installFakeDb((sql) => {
    if (/SELECT id, days, theme_json/.test(sql)) {
      return [[{
        id: 900,
        days: 1,
        theme_json: JSON.stringify({
          travelRegion: "japan",
          startPoint: { name: "Hotel", lat: 35.68, lng: 139.76 },
        }),
      }]];
    }
    if (/FROM trip_days/.test(sql)) {
      return [[{ id: 91, day_number: 1 }]];
    }
    if (/FROM trip_stops ts/.test(sql)) {
      return [[...stops]];
    }
    return [[]];
  });

  const ok = await optimizeTripRoute(1, 900);
  assert.equal(ok, true);
  assert.equal(routesFetches, 1, "Google Routes must be fetched at most once when daily cap is 1");

  // Running again with exhausted cap must make 0 additional Google Routes fetches.
  const okAgain = await optimizeTripRoute(1, 900);
  assert.equal(okAgain, true);
  assert.equal(routesFetches, 1, "Google Routes must not be fetched after daily cap is exhausted");

  // Directly verify shared cap state reports exhausted.
  const quotaCheck = await consumeApiDailyQuota("routes");
  assert.equal(quotaCheck.allowed, false);
});
