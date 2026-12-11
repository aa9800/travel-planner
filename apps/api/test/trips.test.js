import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { getTripDetail, createTripStop, updateTripStop } = await import("../src/modules/trips/trips.repository.js");

const tripRow = {
  id: 9,
  user_id: 42,
  title: "Trip",
  destination: "서울",
  start_date: "2026-01-01",
  end_date: "2026-01-01",
  days: 1,
  theme_json: null,
  status: "draft",
  featured_saved: 0,
};

test("review8: getTripDetail returns each stop's placeId", async () => {
  installFakeDb((sql) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[tripRow]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \?/.test(sql)) {
      return [[{ id: 11, day_number: 1, date: "2026-01-01" }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /td\.day_number = \?/.test(sql)) {
      // Like MySQL, a column is only in the row when the query selects it.
      const row = {
        id: 300, trip_day_id: 11, day_number: 1, name: "Stop", stop_order: 1, arrival_time: "10:00:00",
        transport_type: "walk", travel_minutes_from_prev: 0, distance_km_from_prev: 0, congestion_score: 0,
        category_label: "c", category_key: "activity", stay_minutes: 60, map_x: 0, map_y: 0, is_forked: 0,
        address: "", lat: 1, lng: 2, provider: "internal", provider_place_id: null, phone: null,
        website_url: null, provider_url: null, opening_hours_json: null,
      };
      const selectList = sql.slice(0, sql.indexOf("FROM trip_stops"));
      if (/\bts\.place_id\b/.test(selectList)) {
        row.place_id = 555;
      }
      if (/\bts\.leave_time\b/.test(selectList)) {
        row.leave_time = "11:10:00";
      }
      return [[row]];
    }
    return [[]];
  });

  const detail = await getTripDetail(42, "9", 1);

  assert.equal(detail.stops.length, 1);
  assert.equal(detail.stops[0].placeId, "555");
  assert.equal(detail.stops[0].departureTime, "11:10");
});

function installTripForNewStop() {
  return installFakeDb((sql) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[tripRow]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \? AND day_number = \?/.test(sql)) {
      return [[{ id: 11 }]];
    }
    return [[]];
  });
}

test("review5: createTripStop stores a URL over 255 chars as null instead of a truncated link", async () => {
  const longUrl = `https://example.com/${"a".repeat(300)}`;
  const calls = installTripForNewStop();

  await createTripStop(42, "9", { name: "Cafe", dayNumber: 1, websiteUrl: longUrl, providerUrl: longUrl });

  const insert = calls.find((c) => /INSERT INTO places/.test(c.sql));
  assert.ok(!insert.params.some((value) => typeof value === "string" && value.startsWith("https://example.com/")));
});

test("review5: createTripStop keeps a URL of exactly 255 chars", async () => {
  const url = `https://example.com/${"a".repeat(255 - "https://example.com/".length)}`;
  const calls = installTripForNewStop();

  await createTripStop(42, "9", { name: "Cafe", dayNumber: 1, websiteUrl: url });

  const insert = calls.find((c) => /INSERT INTO places/.test(c.sql));
  assert.ok(insert.params.includes(url));
});

test("stop creation stores explicit locks and defaults older requests to automatic", async () => {
  const calls = installTripForNewStop();
  await createTripStop(42, "9", { name: "Cafe", dayNumber: 1, dayLocked: 1 });
  await createTripStop(42, "9", { name: "Museum", dayNumber: 1 });

  const inserts = calls.filter(({ sql }) => /INSERT INTO trip_stops/.test(sql));
  assert.ok(inserts.every(({ sql }) => /day_locked\s*\)/.test(sql)));
  assert.deepEqual(inserts.map(({ params }) => params.at(-1)), [1, 0]);
});

test("stop updates and detail reads round-trip the day lock", async () => {
  let dayLocked = 0;
  const day = { id: 11, day_number: 1, date: "2026-01-01" };
  const stop = { id: 300, trip_day_id: 11, place_id: 555, day_number: 1, name: "Cafe", stop_order: 1 };
  installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) return [[tripRow]];
    if (/FROM trip_days\s+WHERE trip_id = \?/.test(sql)) return [[day]];
    if (/WHERE ts.id = \? AND td.trip_id = \?/.test(sql)) return [[stop]];
    if (/UPDATE trip_stops/.test(sql) && /day_locked = \?/.test(sql)) dayLocked = params.at(-2);
    if (/FROM trip_stops ts/.test(sql) && /td\.day_number = \?/.test(sql)) {
      return [[{ ...stop, day_locked: /ts\.day_locked/.test(sql) ? dayLocked : undefined }]];
    }
  });

  for (const [payload, expected] of [[{ dayLocked: 1 }, 1], [{ dayLocked: 0 }, 0], [{ dayLocked: 1 }, 1], [{}, 0]]) {
    assert.equal(await updateTripStop(42, "9", "300", payload), true);
    const detail = await getTripDetail(42, "9", 1);
    assert.equal(detail.stops[0].dayLocked, expected);
  }
});
