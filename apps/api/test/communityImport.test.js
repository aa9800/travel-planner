import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { importCommunityRoute } = await import("../src/modules/community/community.repository.js");

function stop(placeId, order) {
  return {
    trip_day_id: 11,
    place_id: placeId,
    stop_order: order,
    arrival_time: "10:00:00",
    leave_time: "11:00:00",
    transport_type: "walk",
    travel_minutes_from_prev: 0,
    distance_km_from_prev: 0,
    congestion_score: 0,
    memo: null,
    category_label: "c",
    category_key: "activity",
    stay_minutes: 60,
    map_x: 0,
    map_y: 0,
    is_forked: 0,
  };
}

// A fake database holding one community route (id 5, trip 9). The route row is only returned
// when the query filters on status = 'published' and the route is published, or does not filter.
function installRoute({ title = "T", status = "published", cloneRows = 1, stops = null } = {}) {
  return installFakeDb((sql) => {
    if (/FROM community_routes cr/.test(sql)) {
      if (/cr\.status = 'published'/.test(sql) && status !== "published") {
        return [[]];
      }
      return [[{ id: 5, trip_id: 9, title, destination: "D", start_date: "2026-01-01", end_date: "2026-01-02", days: 1, theme_json: null }]];
    }
    if (/FROM trip_days/.test(sql)) {
      return [[{ id: 11, day_number: 1, date: "2026-01-01" }]];
    }
    if (/FROM trip_stops ts/.test(sql)) {
      // place 100 is used twice: it must be cloned once and both stops share the clone.
      return [stops ?? [stop(100, 1), stop(200, 2), stop(100, 3)]];
    }
    if (/INSERT INTO places/.test(sql)) {
      // INSERT ... SELECT copies nothing when the source place row is gone.
      return [{ affectedRows: cloneRows }];
    }
    return [[]];
  });
}

const isWrite = (c) => /^\s*(INSERT|UPDATE|DELETE)/.test(c.sql);

test("review2: an unpublished route cannot be imported and nothing is written", async () => {
  for (const status of ["hidden", "draft", "deleted"]) {
    const calls = installRoute({ status });

    const result = await importCommunityRoute(42, "5");

    assert.equal(result, null, status);
    assert.ok(!calls.some(isWrite), `${status}: no writes`);
    assert.ok(!calls.some((c) => c.sql === "COMMIT"), `${status}: no commit`);
  }
});

test("review2: the transaction starts before the route, days and stops are read", async () => {
  const calls = installRoute();

  await importCommunityRoute(42, "5");

  const begin = calls.findIndex((c) => c.sql === "BEGIN");
  const routeRead = calls.findIndex((c) => /FROM community_routes cr/.test(c.sql));
  const daysRead = calls.findIndex((c) => /FROM trip_days/.test(c.sql));
  const stopsRead = calls.findIndex((c) => /FROM trip_stops ts/.test(c.sql));
  assert.ok(begin >= 0 && begin < routeRead && begin < daysRead && begin < stopsRead);
  assert.equal(calls.at(-1).sql, "COMMIT");
});

test("review2: a place clone that copies no row rolls the import back", async () => {
  const calls = installRoute({ cloneRows: 0 });

  await assert.rejects(importCommunityRoute(42, "5"));

  assert.ok(calls.some((c) => c.sql === "ROLLBACK"));
  assert.ok(!calls.some((c) => c.sql === "COMMIT"));
  assert.ok(!calls.some((c) => /INSERT INTO trip_stops/.test(c.sql)));
});

test("review2: cloned places keep only http(s) website and provider URLs", async () => {
  const calls = installRoute();

  await importCommunityRoute(42, "5");

  const clone = calls.find((c) => /INSERT INTO places/.test(c.sql));
  const select = clone.sql.slice(clone.sql.indexOf("SELECT"));
  for (const column of ["website_url", "provider_url"]) {
    assert.match(
      select,
      new RegExp(`CASE WHEN ${column} REGEXP '\\^https\\?://' THEN ${column} ELSE NULL END`),
      column,
    );
  }
});

test("review2: imported trip title fits trips.title VARCHAR(120)", async () => {
  const longTitle = "가".repeat(120);
  const calls = installRoute({ title: longTitle });

  const result = await importCommunityRoute(42, "5");

  const tripInsert = calls.find((c) => /INSERT INTO trips/.test(c.sql));
  const title = tripInsert.params[2];
  assert.ok([...title].length <= 120, `length ${[...title].length}`);
  assert.ok(title.endsWith(" 가져온 일정"));
  assert.equal(result.title, title);

  const shortCalls = installRoute({ title: "부산 여행" });
  await importCommunityRoute(42, "5");
  assert.equal(shortCalls.find((c) => /INSERT INTO trips/.test(c.sql)).params[2], "부산 여행 가져온 일정");
});

test("item2a: imported stops point at cloned places, never the author's rows", async () => {
  const calls = installRoute();

  const result = await importCommunityRoute(42, "5");
  assert.ok(result);

  const stopInserts = calls.filter((c) => /INSERT INTO trip_stops/.test(c.sql));
  const placeClones = calls.filter((c) => /INSERT INTO places/.test(c.sql));
  const newPlaceIds = stopInserts.map((c) => c.params[2]);

  assert.equal(stopInserts.length, 3);
  for (const id of newPlaceIds) {
    assert.ok(id !== 100 && id !== 200, `stop still points at original place ${id}`);
  }

  assert.equal(placeClones.length, 2);
  for (const clone of placeClones) {
    assert.match(clone.sql, /SELECT[\s\S]+FROM places[\s\S]+WHERE id = \?/);
  }
  const cloneBySource = new Map(placeClones.map((c) => [c.params.at(-1), c.params[0]]));
  assert.deepEqual([...cloneBySource.keys()].sort(), [100, 200]);
  assert.deepEqual(newPlaceIds, [cloneBySource.get(100), cloneBySource.get(200), cloneBySource.get(100)]);

  // Clones are written inside the same transaction, before the stops that use them.
  const firstClone = calls.indexOf(placeClones[0]);
  const firstStop = calls.indexOf(stopInserts[0]);
  const tripInsert = calls.findIndex((c) => /INSERT INTO trips/.test(c.sql));
  assert.ok(tripInsert < firstClone && firstClone < firstStop);
});
