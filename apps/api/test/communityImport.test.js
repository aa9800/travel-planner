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

test("item2a: imported stops point at cloned places, never the author's rows", async () => {
  const calls = installFakeDb((sql) => {
    if (/FROM community_routes cr/.test(sql)) {
      return [[{ id: 5, trip_id: 9, title: "T", destination: "D", start_date: "2026-01-01", end_date: "2026-01-02", days: 1, theme_json: null }]];
    }
    if (/FROM trip_days/.test(sql)) {
      return [[{ id: 11, day_number: 1, date: "2026-01-01" }]];
    }
    if (/FROM trip_stops ts/.test(sql)) {
      // place 100 is used twice: it must be cloned once and both stops share the clone.
      return [[stop(100, 1), stop(200, 2), stop(100, 3)]];
    }
    return [[]];
  });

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
