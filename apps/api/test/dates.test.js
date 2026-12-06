import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { getDbPool } = await import("../src/database/mysql.js");
const { listCommunityRoutes } = await import("../src/modules/community/community.repository.js");
const { formatDotDate, todayLocal } = await import("../src/lib/dateOnly.js");

test("dates: DATE columns come back as YYYY-MM-DD strings, not shifted Date objects", () => {
  const config = getDbPool().pool.config.connectionConfig;
  assert.deepEqual(config.dateStrings, ["DATE"]);
});

test("dates: date-only strings format without any timezone shift", () => {
  assert.equal(formatDotDate("2026-07-18"), "2026.07.18");
  assert.equal(formatDotDate("2026-01-01"), "2026.01.01");
  assert.match(todayLocal(), /^\d{4}-\d{2}-\d{2}$/);
});

test("dates: community route list shows the stored start and end dates", async () => {
  installFakeDb((sql) => {
    if (/FROM community_routes cr/.test(sql)) {
      return [[{
        id: 16001, title: "t", description: "", theme: "coast", like_count: 0, comment_count: 0,
        fork_count: 0, published_at: "2026-06-09 21:56:57", author: "a", destination: "d",
        start_date: "2026-07-17", end_date: "2026-07-19", days: 3, theme_json: "{}",
      }]];
    }
    return [[]];
  });

  const routes = await listCommunityRoutes();
  assert.equal(routes[0].dateRange, "2026.07.17 - 07.19");
});
