import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { listUserTrips, getTripDetail, updateTripStop } = await import(
  "../src/modules/trips/trips.repository.js"
);
const { getMySummary } = await import("../src/modules/content/content.repository.js");

test("dates & trips: listUserTrips and getTripDetail format Date objects with toDateOnly", async () => {
  installFakeDb((sql) => {
    if (/SELECT id, title, destination, start_date, end_date/.test(sql)) {
      return [[{
        id: 10,
        title: "Test Trip",
        destination: "서울",
        start_date: new Date(2026, 6, 18),
        end_date: new Date(2026, 6, 20),
        days: 3,
        status: "draft",
        featured_saved: 0,
      }]];
    }
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{
        id: 10,
        user_id: 42,
        title: "Test Trip",
        destination: "서울",
        start_date: new Date(2026, 6, 18),
        end_date: new Date(2026, 6, 20),
        days: 3,
        theme_json: null,
        status: "draft",
        featured_saved: 0,
      }]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \?/.test(sql)) {
      return [[
        { id: 101, day_number: 1, date: new Date(2026, 6, 18) },
        { id: 102, day_number: 2, date: new Date(2026, 6, 19) },
      ]];
    }
    return [[]];
  });

  const list = await listUserTrips(42);
  assert.equal(list[0].startDate, "2026-07-18");
  assert.equal(list[0].endDate, "2026-07-20");

  const detail = await getTripDetail(42, 10, 1);
  assert.equal(detail.trip.startDate, "2026-07-18");
  assert.equal(detail.trip.endDate, "2026-07-20");
  assert.equal(detail.tripConfig.startDate, "2026-07-18");
  assert.equal(detail.days[0].date, "2026-07-18");
  assert.equal(detail.days[1].date, "2026-07-19");
});

test("trips: updateTripStop keeps existing trip_day_id when dayNumber is omitted", async () => {
  const calls = installFakeDb((sql) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{
        id: 10,
        user_id: 42,
        title: "Test",
        destination: "서울",
        start_date: "2026-07-18",
        end_date: "2026-07-19",
        days: 2,
        theme_json: null,
        status: "draft",
        featured_saved: 0,
      }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      return [[{
        id: 500,
        trip_day_id: 202,
        place_id: 300,
        stop_order: 1,
        arrival_time: "14:00:00",
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        congestion_score: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
        provider: "internal",
        provider_place_id: null,
        phone: null,
        website_url: null,
        provider_url: null,
        opening_hours_json: null,
      }]];
    }
    return [[]];
  });

  const updated = await updateTripStop(42, 10, 500, { name: "수정된 카페" });
  assert.equal(updated, true);

  const stopUpdate = calls.find((c) => /UPDATE trip_stops/.test(c.sql));
  assert.equal(stopUpdate.params[0], 202, "existing day 2 trip_day_id must be preserved");
  assert.equal(stopUpdate.params[1], 1, "existing stop_order must be preserved");
});

test("trips: updateTripStop preserves stop_order over 999, appends when moving day, and reorders accurately", async () => {
  // 1) stop_order = 1001 is preserved without clamping to 999
  const calls1001 = installFakeDb((sql) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      return [[{
        id: 501,
        trip_day_id: 202,
        place_id: 301,
        stop_order: 1001,
        arrival_time: "14:00:00",
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 501, { name: "카페 수정" });
  const update1001 = calls1001.find((c) => /UPDATE trip_stops\s+SET\s+trip_day_id/.test(c.sql));
  assert.equal(update1001.params[0], 202);
  assert.equal(update1001.params[1], 1001, "stop_order > 999 must not be clamped when omitted");

  // 2) moving to another day without stopOrder appends to next day's max + 1
  const callsMove = installFakeDb((sql) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      return [[{
        id: 501,
        trip_day_id: 201,
        place_id: 301,
        stop_order: 1,
        arrival_time: "10:00:00",
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \? AND day_number = \?/.test(sql)) {
      return [[{ id: 202 }]];
    }
    if (/MAX\(stop_order\)/.test(sql)) {
      return [[{ nextOrder: 4 }]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 501, { dayNumber: 2 });
  const updateMove = callsMove.find((c) => /UPDATE trip_stops\s+SET\s+trip_day_id/.test(c.sql));
  assert.equal(updateMove.params[0], 202);
  assert.equal(updateMove.params[1], 4, "moving day without stopOrder should append to destination day");

  // 3) explicit stopOrder to an earlier position wins tie-break over existing stop at that order
  const stateStops = [
    { id: 10, trip_day_id: 201, stop_order: 1, arrival_time: "09:00:00" },
    { id: 20, trip_day_id: 201, stop_order: 2, arrival_time: "11:00:00" },
    { id: 30, trip_day_id: 201, stop_order: 3, arrival_time: "13:00:00" },
  ];
  installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 1 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[0]);
      return [[{
        ...target,
        place_id: 300,
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/UPDATE trip_stops\s+SET\s+trip_day_id/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[13]);
      if (target) {
        target.trip_day_id = params[0];
        target.stop_order = params[1];
        target.arrival_time = params[2];
      }
      return [[]];
    }
    if (/SELECT id\s+FROM trip_stops\s+WHERE trip_day_id = \?/.test(sql)) {
      const sorted = stateStops
        .filter((s) => s.trip_day_id === params[0])
        .sort((a, b) => a.stop_order - b.stop_order || a.arrival_time.localeCompare(b.arrival_time) || a.id - b.id);
      return [sorted.map((s) => ({ id: s.id }))];
    }
    if (/UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[1]);
      if (target) target.stop_order = params[0];
      return [[]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 30, { stopOrder: 1 });
  const orderedIds = [...stateStops].sort((a, b) => a.stop_order - b.stop_order).map((s) => s.id);
  assert.deepEqual(orderedIds, [30, 10, 20]);
});

test("content: getMySummary guards missing end_date and preserves cross-year end date", async () => {
  installFakeDb((sql) => {
    if (/FROM community_route_bookmarks crb/.test(sql)) {
      return [[
        {
          id: 1,
          route_id: 16001,
          trip_id: 13001,
          title: "Single",
          title_en: null,
          description: "",
          description_en: null,
          theme: "coast",
          like_count: 1,
          comment_count: 0,
          fork_count: 0,
          published_at: "2026-06-09",
          saved_at: "2026-06-10",
          author: "a",
          destination: "제주",
          destination_en: null,
          start_date: "2026-07-18",
          end_date: null,
          days: 1,
          theme_json: "{}",
        },
        {
          id: 2,
          route_id: 16002,
          trip_id: 13002,
          title: "CrossYear",
          title_en: null,
          description: "",
          description_en: null,
          theme: "urban",
          like_count: 1,
          comment_count: 0,
          fork_count: 0,
          published_at: "2026-12-30",
          saved_at: "2026-12-30",
          author: "b",
          destination: "서울",
          destination_en: null,
          start_date: "2026-12-30",
          end_date: "2027-01-02",
          days: 4,
          theme_json: "{}",
        },
      ]];
    }
    return [[]];
  });

  const summary = await getMySummary(42, "ko");
  assert.equal(summary.savedCommunityRoutes[0].dateRange, "2026.07.18");
  assert.equal(summary.savedCommunityRoutes[1].dateRange, "2026.12.30 - 2027.01.02");
});

test("trips F3: clamps explicit stopOrder to INT range and target day insertable bounds", async () => {
  const stateStops = [
    { id: 10, trip_day_id: 201, stop_order: 1, arrival_time: "09:00:00" },
    { id: 20, trip_day_id: 201, stop_order: 2, arrival_time: "11:00:00" },
    { id: 30, trip_day_id: 201, stop_order: 3, arrival_time: "13:00:00" },
    { id: 40, trip_day_id: 202, stop_order: 1, arrival_time: "10:00:00" },
    { id: 50, trip_day_id: 202, stop_order: 2, arrival_time: "12:00:00" },
  ];

  const callsSameDay = installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[0]);
      return [[{
        ...target,
        place_id: 300,
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/SELECT id\s+FROM trip_stops\s+WHERE trip_day_id = \?/.test(sql)) {
      const sorted = stateStops
        .filter((s) => s.trip_day_id === params[0])
        .sort((a, b) => a.stop_order - b.stop_order || a.arrival_time.localeCompare(b.arrival_time) || a.id - b.id);
      return [sorted.map((s) => ({ id: s.id }))];
    }
    if (/UPDATE trip_stops\s+SET\s+trip_day_id/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[13]);
      if (target) {
        target.trip_day_id = params[0];
        target.stop_order = params[1];
        target.arrival_time = params[2];
      }
      return [[]];
    }
    if (/UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[1]);
      if (target) target.stop_order = params[0];
      return [[]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 10, { stopOrder: 2147483648 });
  const mainUpdateSameDay = callsSameDay.find((c) => /UPDATE trip_stops\s+SET\s+trip_day_id/.test(c.sql));
  assert.ok(mainUpdateSameDay.params[1] <= 2147483647, `must not exceed INT max, got ${mainUpdateSameDay.params[1]}`);
  assert.equal(mainUpdateSameDay.params[1], 3, "same-day explicit stopOrder must clamp to insertable max 3");

  const callsCrossDay = installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[0]);
      return [[{
        ...target,
        place_id: 300,
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        name: "카페",
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \? AND day_number = \?/.test(sql)) {
      return [[{ id: 202 }]];
    }
    if (/SELECT id\s+FROM trip_stops\s+WHERE trip_day_id = \?/.test(sql)) {
      const sorted = stateStops
        .filter((s) => s.trip_day_id === params[0])
        .sort((a, b) => a.stop_order - b.stop_order || a.arrival_time.localeCompare(b.arrival_time) || a.id - b.id);
      return [sorted.map((s) => ({ id: s.id }))];
    }
    if (/UPDATE trip_stops\s+SET\s+trip_day_id/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[13]);
      if (target) {
        target.trip_day_id = params[0];
        target.stop_order = params[1];
        target.arrival_time = params[2];
      }
      return [[]];
    }
    if (/UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[1]);
      if (target) target.stop_order = params[0];
      return [[]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 20, { dayNumber: 2, stopOrder: 2147483648 });
  const mainUpdateCrossDay = callsCrossDay.find((c) => /UPDATE trip_stops\s+SET\s+trip_day_id/.test(c.sql));
  assert.ok(mainUpdateCrossDay.params[1] <= 2147483647, `must not exceed INT max, got ${mainUpdateCrossDay.params[1]}`);
  assert.equal(mainUpdateCrossDay.params[1], 3, "cross-day explicit stopOrder must clamp to target day insertable max 3");
});

test("trips F4: does not renumber stop_order when only name changes, verified through final SQL update", async () => {
  const stateStops = [
    { id: 501, trip_day_id: 202, stop_order: 1001, arrival_time: "14:00:00", name: "카페" },
  ];

  const calls = installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[0]);
      return [[{
        ...target,
        place_id: 301,
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/UPDATE trip_stops\s+SET\s+trip_day_id/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[13]);
      if (target) {
        target.trip_day_id = params[0];
        target.stop_order = params[1];
        target.arrival_time = params[2];
      }
      return [[]];
    }
    if (/SELECT id\s+FROM trip_stops\s+WHERE trip_day_id = \?/.test(sql)) {
      const sorted = stateStops
        .filter((s) => s.trip_day_id === params[0])
        .sort((a, b) => a.stop_order - b.stop_order || a.arrival_time.localeCompare(b.arrival_time) || a.id - b.id);
      return [sorted.map((s) => ({ id: s.id }))];
    }
    if (/UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[1]);
      if (target) target.stop_order = params[0];
      return [[]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 501, { name: "카페 수정" });

  const reorderUpdates = calls.filter((c) => /UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(c.sql));
  assert.equal(reorderUpdates.length, 0, "renumbering SQL must not run when day and order did not change");
  assert.equal(stateStops[0].stop_order, 1001, "stop_order must remain 1001 after all SQL updates");
});

test("trips G6: does not clamp or renumber stop_order when same day and same stopOrder (1001) are sent", async () => {
  const stateStops = [
    { id: 502, trip_day_id: 202, stop_order: 1001, arrival_time: "14:00:00", name: "카페" },
  ];

  const calls = installFakeDb((sql, params) => {
    if (/FROM trips\s+WHERE id = \? AND user_id = \?/.test(sql)) {
      return [[{ id: 10, user_id: 42, title: "Test", destination: "서울", days: 2 }]];
    }
    if (/FROM trip_days\s+WHERE trip_id = \? AND day_number = \?/.test(sql)) {
      return [[{ id: 202 }]];
    }
    if (/FROM trip_stops ts/.test(sql) && /WHERE ts\.id = \? AND td\.trip_id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[0]);
      return [[{
        ...target,
        place_id: 302,
        transport_type: "walk",
        travel_minutes_from_prev: 0,
        distance_km_from_prev: 0,
        category_key: "cafe",
        stay_minutes: 60,
        is_forked: 0,
        address: "서울",
        lat: 37.5,
        lng: 127.0,
      }]];
    }
    if (/UPDATE trip_stops\s+SET\s+trip_day_id/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[13]);
      if (target) {
        target.trip_day_id = params[0];
        target.stop_order = params[1];
        target.arrival_time = params[2];
      }
      return [[]];
    }
    if (/SELECT id\s+FROM trip_stops\s+WHERE trip_day_id = \?/.test(sql)) {
      const sorted = stateStops
        .filter((s) => s.trip_day_id === params[0])
        .sort((a, b) => a.stop_order - b.stop_order || a.arrival_time.localeCompare(b.arrival_time) || a.id - b.id);
      return [sorted.map((s) => ({ id: s.id }))];
    }
    if (/UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(sql)) {
      const target = stateStops.find((s) => s.id === params[1]);
      if (target) target.stop_order = params[0];
      return [[]];
    }
    return [[]];
  });

  await updateTripStop(42, 10, 502, { dayNumber: 2, stopOrder: 1001, name: "카페 수정" });

  const reorderUpdates = calls.filter((c) => /UPDATE trip_stops\s+SET stop_order = \?\s+WHERE id = \?/.test(c.sql));
  assert.equal(reorderUpdates.length, 0, "renumbering SQL must not run when same day and same stopOrder are submitted");
  assert.equal(stateStops[0].stop_order, 1001, "stop_order must remain 1001 when same stopOrder is submitted");
});
