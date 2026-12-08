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
const { getHomeContent, getCommunityRoutes: getHomeCommunityRoutes, getMySummary } = await import(
  "../src/modules/content/content.repository.js"
);
const {
  createCommunityRouteComment,
  listCommunityRoutes,
  getCommunityRouteDetail,
  publishCommunityRoute,
} = await import("../src/modules/community/community.repository.js");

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
  // Reject non-exact primary tags and out-of-range q values
  assert.equal(resolveRequestLang({ headers: { "accept-language": "eng" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "enm" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "kok" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=2,ko" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=-1,ko" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=1.5,ko" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=1.,ko;q=0.5" } }), "en");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=0.,ko;q=0.5" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=1.000,ko;q=0.5" } }), "en");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=1.0000,ko;q=0.5" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en;q=1.1,ko;q=0.5" } }), "ko");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "en-GB;q=0.8,ko;q=0.5" } }), "en");
  assert.equal(resolveRequestLang({ headers: { "accept-language": "ko-KR;q=0.9,en;q=0.5" } }), "ko");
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
  assert.match(sql, /ELSE title_en/i);
  assert.match(sql, /ELSE destination_en/i);
  assert.match(sql, /ELSE description_en/i);
  assert.match(sql, /UPDATE trips[\s\S]*?WHERE id BETWEEN 13001 AND 13010;/i);
  assert.match(sql, /UPDATE community_routes[\s\S]*?WHERE id BETWEEN 16001 AND 16010;/i);
});

test("localization: getHomeContent avoids mixed Korean/English description when destination_en is blank", async () => {
  installFakeDb((sql) => {
    if (/FROM trips t/.test(sql) && /WHERE t\.featured_home = TRUE/.test(sql)) {
      return [[{
        id: 99002,
        title: "내 제주 여행",
        title_en: null,
        destination: "제주",
        destination_en: null,
        start_date: "2026-07-17",
        days: 2,
        theme_json: JSON.stringify({}),
        optimization_score: 80,
        stop_count: 5,
      }]];
    }
    return [[]];
  });

  const enHome = await getHomeContent("en");
  assert.equal(enHome.upcomingTrip.description, "제주에서 출발 · 총 5개 장소");
});

test("localization fallback: repositories succeed without _en columns (pre-014 DB)", async () => {
  installFakeDb((sql) => {
    if (/_en\b/.test(sql)) {
      const error = new Error("Unknown column 't.title_en' in 'field list'");
      error.code = "ER_BAD_FIELD_ERROR";
      error.errno = 1054;
      throw error;
    }
    if (/FROM trips t/.test(sql) && /WHERE t\.featured_home = TRUE/.test(sql)) {
      return [[{
        id: 13001,
        title: "제주 동쪽 해안 드라이브 3일 플랜",
        destination: "제주",
        start_date: "2026-07-17",
        days: 3,
        theme_json: JSON.stringify({}),
        optimization_score: 82,
        stop_count: 8,
      }]];
    }
    if (/FROM community_routes cr/.test(sql) && /WHERE cr\.id = \?/.test(sql)) {
      return [[{
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        description: "LA 코스 요약",
        theme: "coast",
        like_count: 10,
        comment_count: 3,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
      }]];
    }
    if (/FROM community_routes cr/.test(sql)) {
      return [[{
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        description: "LA 코스 요약",
        theme: "coast",
        like_count: 10,
        comment_count: 3,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
        thumbnail_url: null,
      }]];
    }
    if (/FROM community_route_bookmarks crb/.test(sql)) {
      return [[{
        id: 1,
        route_id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        description: "LA 코스 요약",
        theme: "coast",
        like_count: 10,
        comment_count: 3,
        fork_count: 17,
        published_at: "2026-06-09",
        saved_at: "2026-06-10",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: "{}",
      }]];
    }
    return [[]];
  });

  const home = await getHomeContent("en");
  assert.equal(home.upcomingTrip.title, "제주 동쪽 해안 드라이브 3일 플랜");
  assert.equal(home.popularDestinations[0].title, "LA 해안 드라이브 2일 코스");

  const homeRoutes = await getHomeCommunityRoutes("en");
  assert.equal(homeRoutes[0].title, "LA 해안 드라이브 2일 코스");

  const routes = await listCommunityRoutes(null, "en");
  assert.equal(routes[0].title, "LA 해안 드라이브 2일 코스");

  const detail = await getCommunityRouteDetail("16010", null, "en");
  assert.equal(detail.title, "LA 해안 드라이브 2일 코스");

  const summary = await getMySummary(42, "en");
  assert.equal(summary.savedCommunityRoutes[0].title, "LA 해안 드라이브 2일 코스");
});

test("community publish: republishing an existing route clears stale title_en and description_en", async () => {
  const calls = installFakeDb((sql) => {
    if (/SELECT id, title, destination/.test(sql)) {
      return [[{ id: 13001, title: "원본 일정", destination: "제주" }]];
    }
    if (/SELECT COUNT\(\*\) AS stop_count/.test(sql)) {
      return [[{ stop_count: 3 }]];
    }
    if (/SELECT id\s+FROM community_routes/.test(sql)) {
      return [[{ id: 16001 }]];
    }
    return [[]];
  });

  await publishCommunityRoute(1, {
    tripId: 13001,
    title: "새로 고친 제목",
    description: "새로 고친 설명",
    theme: "coast",
    tags: ["제주"],
  });

  const updateCall = calls.find((c) => /UPDATE community_routes/.test(c.sql));
  assert.ok(updateCall);
  assert.match(updateCall.sql, /title_en\s*=\s*NULL/i);
  assert.match(updateCall.sql, /description_en\s*=\s*NULL/i);
});

test("migration 015: adds nullable author/tag localization columns and populates demo IDs without deletes", () => {
  const migration015Path = join(
    here,
    "..",
    "src",
    "database",
    "sql",
    "015_demo_author_tag_localization.sql",
  );
  const sql = readFileSync(migration015Path, "utf8");
  assert.doesNotMatch(sql, /\b(DELETE|DROP|TRUNCATE)\b/i);
  assert.match(sql, /nickname_en\s+VARCHAR\(60\)\s+NULL/i);
  assert.match(sql, /tag_name_en\s+VARCHAR\(60\)\s+NULL/i);
  for (let id = 12001; id <= 12010; id += 1) {
    assert.match(sql, new RegExp(`WHEN ${id} THEN`));
  }
  for (let id = 18001; id <= 18040; id += 1) {
    assert.match(sql, new RegExp(`WHEN ${id} THEN`));
  }
  assert.match(sql, /ELSE nickname_en/i);
  assert.match(sql, /ELSE tag_name_en/i);
  assert.match(sql, /UPDATE users[\s\S]*?WHERE id BETWEEN 12001 AND 12010;/i);
  assert.match(sql, /UPDATE route_tags[\s\S]*?WHERE id BETWEEN 18001 AND 18040;/i);
});

test("localization 015: community list/detail localize demo author and tags on en while preserving user rows", async () => {
  installFakeDb((sql) => {
    if (/FROM community_routes cr/.test(sql) && /WHERE cr\.id = \?/.test(sql)) {
      return [[{
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        title_en: "LA Coastal Drive (2 Days)",
        description: "LA 코스 요약",
        description_en: "LA route summary",
        theme: "coast",
        like_count: 10,
        comment_count: 3,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        author_en: "West Coaster",
        destination: "로스앤젤레스",
        destination_en: "Los Angeles",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
      }]];
    }
    if (/FROM community_routes cr/.test(sql)) {
      return [[
        {
          id: 16010,
          trip_id: 13010,
          title: "LA 해안 드라이브 2일 코스",
          title_en: "LA Coastal Drive (2 Days)",
          description: "LA 코스 요약",
          description_en: "LA route summary",
          theme: "coast",
          like_count: 10,
          comment_count: 3,
          fork_count: 17,
          published_at: "2026-06-09 21:56:57",
          author: "웨스트코스트러",
          author_en: "West Coaster",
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
          title: "사용자 여행",
          title_en: null,
          description: "사용자 설명",
          description_en: null,
          theme: "urban",
          like_count: 1,
          comment_count: 0,
          fork_count: 0,
          published_at: "2026-06-10 12:00:00",
          author: "김여행",
          author_en: null,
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
    if (/FROM route_tags/.test(sql) && /WHERE community_route_id = \?/.test(sql)) {
      return [[
        { tag_name: "미국", tag_name_en: "USA" },
        { tag_name: "드라이브", tag_name_en: "Drive" },
      ]];
    }
    if (/FROM route_tags/.test(sql)) {
      return [[
        { community_route_id: 16010, tag_name: "미국", tag_name_en: "USA" },
        { community_route_id: 16010, tag_name: "드라이브", tag_name_en: "Drive" },
        { community_route_id: 99001, tag_name: "내태그", tag_name_en: null },
      ]];
    }
    return [[]];
  });

  const enRoutes = await listCommunityRoutes(null, "en");
  assert.equal(enRoutes[0].author, "West Coaster");
  assert.deepEqual(enRoutes[0].tags, ["USA", "Drive"]);
  assert.equal(enRoutes[1].author, "김여행");
  assert.deepEqual(enRoutes[1].tags, ["내태그"]);

  const koRoutes = await listCommunityRoutes(null, "ko");
  assert.equal(koRoutes[0].author, "웨스트코스트러");
  assert.deepEqual(koRoutes[0].tags, ["미국", "드라이브"]);

  const enDetail = await getCommunityRouteDetail("16010", null, "en");
  assert.equal(enDetail.author, "West Coaster");
  assert.deepEqual(enDetail.tags, ["USA", "Drive"]);
});

test("localization F1: 014-only DB (without 015) keeps 014 English titles/descriptions/destinations while falling back author/tags", async () => {
  const calls = installFakeDb((sql) => {
    if (/\bnickname_en\b/.test(sql)) {
      const error = new Error("Unknown column 'u.nickname_en' in 'field list'");
      error.code = "ER_BAD_FIELD_ERROR";
      error.errno = 1054;
      throw error;
    }
    if (/\btag_name_en\b/.test(sql)) {
      const error = new Error("Unknown column 'tag_name_en' in 'field list'");
      error.code = "ER_BAD_FIELD_ERROR";
      error.errno = 1054;
      throw error;
    }
    const with014 = (row) => ({
      ...row,
      ...(/\btitle_en\b/.test(sql) ? { title_en: row._title_en } : {}),
      ...(/\bdescription_en\b/.test(sql) ? { description_en: row._description_en } : {}),
      ...(/\bdestination_en\b/.test(sql) ? { destination_en: row._destination_en } : {}),
    });
    if (/FROM trips t/.test(sql) && /WHERE t\.featured_home = TRUE/.test(sql)) {
      return [[with014({
        id: 13001,
        title: "제주 동쪽 해안 드라이브 3일 플랜",
        _title_en: "East Jeju Coastal Drive (3 Days)",
        destination: "제주",
        _destination_en: "Jeju",
        start_date: "2026-07-17",
        days: 3,
        theme_json: JSON.stringify({}),
        optimization_score: 82,
        stop_count: 8,
      })]];
    }
    if (/FROM community_routes cr/.test(sql) && /WHERE cr\.id = \?/.test(sql)) {
      return [[with014({
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        _title_en: "LA Coastal Drive (2 Days)",
        description: "LA 코스 요약",
        _description_en: "LA route summary",
        theme: "coast",
        like_count: 10,
        comment_count: 1,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        _destination_en: "Los Angeles",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
      })]];
    }
    if (/FROM community_routes cr/.test(sql)) {
      return [[with014({
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        _title_en: "LA Coastal Drive (2 Days)",
        description: "LA 코스 요약",
        _description_en: "LA route summary",
        theme: "coast",
        like_count: 10,
        comment_count: 1,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        _destination_en: "Los Angeles",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
        thumbnail_url: null,
      })]];
    }
    if (/FROM community_route_bookmarks crb/.test(sql)) {
      return [[with014({
        id: 1,
        route_id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        _title_en: "LA Coastal Drive (2 Days)",
        description: "LA 코스 요약",
        _description_en: "LA route summary",
        theme: "coast",
        like_count: 10,
        comment_count: 1,
        fork_count: 17,
        published_at: "2026-06-09",
        saved_at: "2026-06-10",
        author: "웨스트코스트러",
        destination: "로스앤젤레스",
        _destination_en: "Los Angeles",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: "{}",
      })]];
    }
    if (/FROM route_tags/.test(sql)) {
      return [[{ community_route_id: 16010, tag_name: "미국" }]];
    }
    if (/FROM community_route_comments crc/.test(sql)) {
      return [[{
        id: 32025,
        user_id: 12001,
        content: "좋은 코스네요",
        created_at: "2026-06-09 21:56:57",
        author: "주말드라이버",
      }]];
    }
    return [[]];
  });

  const enRoutes = await listCommunityRoutes(null, "en");
  assert.equal(enRoutes[0].title, "LA Coastal Drive (2 Days)");
  assert.equal(enRoutes[0].description, "LA route summary");
  assert.equal(enRoutes[0].destination, "Los Angeles");
  assert.equal(enRoutes[0].author, "웨스트코스트러");
  assert.deepEqual(enRoutes[0].tags, ["미국"]);

  const enDetail = await getCommunityRouteDetail("16010", null, "en");
  assert.equal(enDetail.title, "LA Coastal Drive (2 Days)");
  assert.equal(enDetail.destination, "Los Angeles");
  assert.equal(enDetail.author, "웨스트코스트러");
  assert.equal(enDetail.commentItems[0].author, "주말드라이버");

  const enHome = await getHomeContent("en");
  assert.equal(enHome.popularDestinations[0].title, "LA Coastal Drive (2 Days)");
  assert.equal(enHome.popularDestinations[0].author, "웨스트코스트러");

  const enSummary = await getMySummary(42, "en");
  assert.equal(enSummary.savedCommunityRoutes[0].title, "LA Coastal Drive (2 Days)");
  assert.equal(enSummary.savedCommunityRoutes[0].author, "웨스트코스트러");

  // Feature-key cache (F9): nickname_en and tag_name_en should only be attempted once across distinct queries
  const nicknameAttempts = calls.filter((c) => /\bnickname_en\b/.test(c.sql)).length;
  const tagNameAttempts = calls.filter((c) => /\btag_name_en\b/.test(c.sql)).length;
  assert.equal(nicknameAttempts, 1);
  assert.equal(tagNameAttempts, 1);
});

test("localization F9: feature-key cache avoids re-probing tag_name_en across varying IN (...) lengths", async () => {
  let bookmarkedSet = [16010];
  const calls = installFakeDb((sql) => {
    if (/\btag_name_en\b/.test(sql)) {
      const error = new Error("Unknown column 'tag_name_en' in 'field list'");
      error.code = "ER_BAD_FIELD_ERROR";
      error.errno = 1054;
      throw error;
    }
    if (/FROM community_route_bookmarks crb/.test(sql)) {
      return [bookmarkedSet.map((routeId, idx) => ({
        id: idx + 1,
        route_id: routeId,
        trip_id: 13000 + idx,
        title: `코스 ${routeId}`,
        title_en: `Route ${routeId}`,
        description: "설명",
        description_en: "Desc",
        theme: "coast",
        like_count: 1,
        comment_count: 0,
        fork_count: 0,
        published_at: "2026-06-09",
        saved_at: "2026-06-10",
        author: "작성자",
        author_en: "Author",
        destination: "제주",
        destination_en: "Jeju",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: "{}",
      }))];
    }
    if (/FROM route_tags/.test(sql)) {
      return [bookmarkedSet.map((routeId) => ({ community_route_id: routeId, tag_name: "드라이브" }))];
    }
    return [[]];
  });

  await getMySummary(42, "en");
  bookmarkedSet = [16010, 16011];
  await getMySummary(42, "en");
  bookmarkedSet = [16010, 16011, 16012];
  await getMySummary(42, "en");

  const tagNameAttempts = calls.filter((c) => /\btag_name_en\b/.test(c.sql)).length;
  assert.equal(tagNameAttempts, 1);
});

test("localization F11: community detail comments localize demo author nickname_en on en and keep regular users intact", async () => {
  installFakeDb((sql) => {
    if (/FROM community_routes cr/.test(sql) && /WHERE cr\.id = \?/.test(sql)) {
      return [[{
        id: 16010,
        trip_id: 13010,
        title: "LA 해안 드라이브 2일 코스",
        title_en: "LA Coastal Drive (2 Days)",
        description: "LA 코스 요약",
        description_en: "LA route summary",
        theme: "coast",
        like_count: 10,
        comment_count: 2,
        fork_count: 17,
        published_at: "2026-06-09 21:56:57",
        author: "웨스트코스트러",
        author_en: "West Coaster",
        destination: "로스앤젤레스",
        destination_en: "Los Angeles",
        start_date: "2026-10-01",
        end_date: "2026-10-02",
        days: 2,
        theme_json: JSON.stringify({ travelRegion: "america" }),
      }]];
    }
    if (/FROM community_route_comments crc/.test(sql)) {
      return [[
        {
          id: 32026,
          user_id: 12001,
          content: "그리피스에서 말리부로 빠지는 흐름이 좋아요.",
          created_at: "2026-06-09 21:56:57",
          author: "주말드라이버",
          author_en: "Weekend Driver",
        },
        {
          id: 99010,
          user_id: 5001,
          content: "직접 쓴 댓글",
          created_at: "2026-06-10 12:00:00",
          author: "일반유저",
          author_en: null,
        },
      ]];
    }
    return [[]];
  });

  const enDetail = await getCommunityRouteDetail("16010", null, "en");
  assert.equal(enDetail.commentItems[0].author, "Weekend Driver");
  assert.equal(enDetail.commentItems[1].author, "일반유저");

  const koDetail = await getCommunityRouteDetail("16010", null, "ko");
  assert.equal(koDetail.commentItems[0].author, "주말드라이버");
  assert.equal(koDetail.commentItems[1].author, "일반유저");
});

test("localization F11: createCommunityRouteComment localizes demo author nickname_en on en and falls back without 015", async () => {
  const calls = installFakeDb((sql, params) => {
    if (/SELECT id\s+FROM community_routes/.test(sql)) {
      return [[{ id: 16010 }]];
    }
    if (/SELECT comment_count FROM community_routes/.test(sql)) {
      return [[{ comment_count: 4 }]];
    }
    if (/FROM community_route_comments crc/.test(sql) && /WHERE crc\.id = \?/.test(sql)) {
      const hasNicknameEn = /\bnickname_en\b/.test(sql);
      return [[{
        id: params[0],
        user_id: 12001,
        content: "좋은 코스네요",
        created_at: "2026-06-10 12:30:00",
        author: "주말드라이버",
        ...(hasNicknameEn ? { author_en: "Weekend Driver" } : {}),
      }]];
    }
    return [[]];
  });

  const enCreated = await createCommunityRouteComment(12001, "16010", "좋은 코스네요", "en");
  assert.equal(enCreated.comment.author, "Weekend Driver");
  assert.equal(enCreated.comment.isMine, true);
  assert.equal(enCreated.commentCount, 4);
  assert.ok(calls.some((c) => /FROM community_route_comments crc/.test(c.sql) && /\bnickname_en\b/.test(c.sql)));

  const koCreated = await createCommunityRouteComment(12001, "16010", "좋은 코스네요", "ko");
  assert.equal(koCreated.comment.author, "주말드라이버");

  // Regular user without nickname_en keeps original nickname on en
  installFakeDb((sql, params) => {
    if (/SELECT id\s+FROM community_routes/.test(sql)) {
      return [[{ id: 16010 }]];
    }
    if (/SELECT comment_count FROM community_routes/.test(sql)) {
      return [[{ comment_count: 5 }]];
    }
    if (/FROM community_route_comments crc/.test(sql) && /WHERE crc\.id = \?/.test(sql)) {
      return [[{
        id: params[0],
        user_id: 5001,
        content: "직접 쓴 댓글",
        created_at: "2026-06-10 12:31:00",
        author: "일반유저",
        author_en: null,
      }]];
    }
    return [[]];
  });

  const regularEnCreated = await createCommunityRouteComment(5001, "16010", "직접 쓴 댓글", "en");
  assert.equal(regularEnCreated.comment.author, "일반유저");

  // Pre-015 DB fallback when u.nickname_en column does not exist
  installFakeDb((sql, params) => {
    if (/\bnickname_en\b/.test(sql)) {
      const error = new Error("Unknown column 'u.nickname_en' in 'field list'");
      error.code = "ER_BAD_FIELD_ERROR";
      error.errno = 1054;
      throw error;
    }
    if (/SELECT id\s+FROM community_routes/.test(sql)) {
      return [[{ id: 16010 }]];
    }
    if (/SELECT comment_count FROM community_routes/.test(sql)) {
      return [[{ comment_count: 6 }]];
    }
    if (/FROM community_route_comments crc/.test(sql) && /WHERE crc\.id = \?/.test(sql)) {
      return [[{
        id: params[0],
        user_id: 12001,
        content: "좋은 코스네요",
        created_at: "2026-06-10 12:32:00",
        author: "주말드라이버",
      }]];
    }
    return [[]];
  });

  const fallbackCreated = await createCommunityRouteComment(12001, "16010", "좋은 코스네요", "en");
  assert.equal(fallbackCreated.comment.author, "주말드라이버");
});
