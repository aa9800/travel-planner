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
