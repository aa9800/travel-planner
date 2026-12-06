import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { installFakeDb } from "./helpers/fakeDb.js";
import { listen } from "./helpers/httpApp.js";

const { createApp } = await import("../src/app.js");
const { resolveRequestLang, pickLocalizedText } = await import("../src/lib/requestLang.js");
const { getHomeContent } = await import("../src/modules/content/content.repository.js");
const { listCommunityRoutes, getCommunityRouteDetail } = await import(
  "../src/modules/community/community.repository.js"
);

const here = dirname(fileURLToPath(import.meta.url));
const migrationPath = join(
  here,
  "..",
  "src",
  "database",
  "sql",
  "014_demo_english_localization.sql",
);

test("requestLang: resolves Accept-Language priority and defaults to ko", () => {
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en" } }), "en");
  assert.equal(
    resolveRequestLang({ headers: { "accept-language": "en-US,en;q=0.9,ko;q=0.8" } }),
    "en",
  );
  assert.equal(
    resolveRequestLang({ headers: { "accept-language": "ko-KR,ko;q=0.9,en;q=0.8" } }),
    "ko",
  );
  assert.equal(
    resolveRequestLang({ headers: { "accept-language": "ko;q=0.4,en;q=0.9" } }),
    "en",
  );
  assert.equal(resolveRequestLang({ headers: {} }), "ko");
  assert.equal(pickLocalizedText("en", "한글 제목", "English Title"), "English Title");
  assert.equal(pickLocalizedText("en", "사용자 글", null), "사용자 글");
  assert.equal(pickLocalizedText("ko", "한글 제목", "English Title"), "한글 제목");
});

function installLocalizedFakeDb() {
  return installFakeDb((sql) => {
    if (/FROM trips t/.test(sql) && /WHERE t\.featured_home = TRUE/.test(sql)) {
      return [[
        {
          id: 13001,
          title: "제주 동쪽 해안 드라이브 3일 플랜",
          title_en: "East Jeju Coastal Drive (3 Days)",
          destination: "제주",
          destination_en: "Jeju",
          start_date: "2026-07-17",
          days: 3,
          theme_json: JSON.stringify({ lunchTime: "12:10", dinnerTime: "18:30", tags: ["제주"] }),
          optimization_score: 82,
          stop_count: 8,
        },
      ]];
    }

    if (/FROM trend_snapshots/.test(sql)) {
      return [[{ title: "성수 연무장길", rank_no: 1, tag_name: "팝업" }]];
    }

    if (/FROM community_routes cr/.test(sql) && /WHERE cr\.id = \?/.test(sql)) {
      return [[
        {
          id: 16010,
          trip_id: 13010,
          title: "LA 해안 드라이브 2일 코스",
          title_en: "LA Coastal Drive (2 Days)",
          description: "LA 코스 요약",
          description_en:
            "Splits LA's west coast beaches and city viewpoints across two days for a smoother, drive-optimized itinerary.",
          theme: "coast",
          like_count: 10,
          comment_count: 3,
          fork_count: 17,
          published_at: "2026-06-09 21:56:57",
          author: "웨스트코스트러",
          destination: "로스앤젤레스",
          destination_en: "Los Angeles",
          start_date: "2026-10-01",
          end_date: "2026-10-02",
          days: 2,
          theme_json: JSON.stringify({ travelRegion: "america" }),
        },
      ]];
    }

    if (/FROM community_routes cr/.test(sql)) {
      return [[
        {
          id: 16010,
          trip_id: 13010,
          title: "LA 해안 드라이브 2일 코스",
          title_en: "LA Coastal Drive (2 Days)",
          description: "LA 코스 요약",
          description_en:
            "Splits LA's west coast beaches and city viewpoints across two days for a smoother, drive-optimized itinerary.",
          theme: "coast",
          like_count: 10,
          comment_count: 3,
          fork_count: 17,
          published_at: "2026-06-09 21:56:57",
          author: "웨스트코스트러",
          destination: "로스앤젤레스",
          destination_en: "Los Angeles",
          start_date: "2026-10-01",
          end_date: "2026-10-02",
          days: 2,
          theme_json: JSON.stringify({ travelRegion: "america" }),
          thumbnail_url: null,
        },
        {
          id: 99001,
          trip_id: 99001,
          title: "내가 직접 올린 부산 여행",
          title_en: null,
          description: "사용자 작성 원문",
          description_en: null,
          theme: "urban",
          like_count: 2,
          comment_count: 0,
          fork_count: 0,
          published_at: "2026-06-10 12:00:00",
          author: "user1",
          destination: "부산",
          destination_en: null,
          start_date: "2026-06-11",
          end_date: "2026-06-12",
          days: 2,
          theme_json: JSON.stringify({ travelRegion: "korea" }),
          thumbnail_url: null,
        },
      ]];
    }

    if (/FROM trip_days/.test(sql)) {
      return [[
        { id: 14019, day_number: 1, date: "2026-10-01" },
        { id: 14020, day_number: 2, date: "2026-10-02" },
      ]];
    }

    return [[]];
  });
}

test("localization: getHomeContent returns English demo titles on en and Korean on ko", async () => {
  installLocalizedFakeDb();

  const enHome = await getHomeContent("en");
  assert.equal(enHome.upcomingTrip.title, "East Jeju Coastal Drive (3 Days)");
  assert.equal(enHome.tripConfig.destination, "Jeju");
  assert.match(enHome.upcomingTrip.description, /Jeju departure/);
  assert.equal(enHome.popularDestinations[0].title, "LA Coastal Drive (2 Days)");
  assert.equal(enHome.popularDestinations[0].destination, "Los Angeles");
  assert.equal(enHome.popularDestinations[1].title, "내가 직접 올린 부산 여행");
  assert.equal(enHome.popularDestinations[1].destination, "부산");

  const koHome = await getHomeContent("ko");
  assert.equal(koHome.upcomingTrip.title, "제주 동쪽 해안 드라이브 3일 플랜");
  assert.equal(koHome.tripConfig.destination, "제주");
  assert.equal(koHome.popularDestinations[0].title, "LA 해안 드라이브 2일 코스");
  assert.equal(koHome.popularDestinations[0].destination, "로스앤젤레스");
});

test("localization: community list and detail localize demo rows while keeping user posts intact", async () => {
  installLocalizedFakeDb();

  const enRoutes = await listCommunityRoutes(null, "en");
  assert.equal(enRoutes[0].title, "LA Coastal Drive (2 Days)");
  assert.equal(enRoutes[0].destination, "Los Angeles");
  assert.equal(enRoutes[1].title, "내가 직접 올린 부산 여행");
  assert.equal(enRoutes[1].destination, "부산");

  const enDetail = await getCommunityRouteDetail("16010", null, "en");
  assert.equal(enDetail.title, "LA Coastal Drive (2 Days)");
  assert.equal(enDetail.destination, "Los Angeles");
  assert.equal(enDetail.days[0].title, "Day 1 (Los Angeles)");

  const koDetail = await getCommunityRouteDetail("16010", null, "ko");
  assert.equal(koDetail.title, "LA 해안 드라이브 2일 코스");
  assert.equal(koDetail.destination, "로스앤젤레스");
  assert.equal(koDetail.days[0].title, "1일차 (로스앤젤레스)");
});

test("localization HTTP: /api/home and /api/community/routes respect Accept-Language header", async () => {
  installLocalizedFakeDb();
  const { baseUrl, close } = await listen(createApp());

  try {
    const enHomeRes = await fetch(`${baseUrl}/api/home`, {
      headers: { "Accept-Language": "en" },
    });
    assert.equal(enHomeRes.status, 200);
    const enHome = await enHomeRes.json();
    assert.equal(enHome.popularDestinations[0].title, "LA Coastal Drive (2 Days)");

    const koRoutesRes = await fetch(`${baseUrl}/api/community/routes`, {
      headers: { "Accept-Language": "ko" },
    });
    assert.equal(koRoutesRes.status, 200);
    const koRoutes = await koRoutesRes.json();
    assert.equal(koRoutes.routes[0].title, "LA 해안 드라이브 2일 코스");

    const enDetailRes = await fetch(`${baseUrl}/api/community/routes/16010`, {
      headers: { "Accept-Language": "en-US,en;q=0.9" },
    });
    assert.equal(enDetailRes.status, 200);
    const enDetail = await enDetailRes.json();
    assert.equal(enDetail.route.title, "LA Coastal Drive (2 Days)");
    assert.equal(enDetail.route.destination, "Los Angeles");
  } finally {
    await close();
  }
});

test("migration 014: adds nullable localization columns and populates demo IDs without deletes", () => {
  const sql = readFileSync(migrationPath, "utf8");
  assert.doesNotMatch(sql, /\b(DELETE|DROP|TRUNCATE)\b/i);
  assert.match(sql, /title_en\s+VARCHAR\(120\)\s+NULL/i);
  assert.match(sql, /destination_en\s+VARCHAR\(100\)\s+NULL/i);
  assert.match(sql, /description_en\s+TEXT\s+NULL/i);
  for (let id = 13001; id <= 13010; id += 1) {
    assert.match(sql, new RegExp(`WHEN ${id} THEN`));
  }
  for (let id = 16001; id <= 16010; id += 1) {
    assert.match(sql, new RegExp(`WHEN ${id} THEN`));
  }
});
