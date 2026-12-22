import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { env } from "../src/config/env.js";
import { optimizeTripRoute } from "../src/modules/trips/realisticPipeline.js";
import { createTrip, updateTrip } from "../src/modules/trips/trips.repository.js";
import { createTripStop, deleteTripStop, updateTripStop } from "../src/modules/trips/tripStops.repository.js";
import { getStopList } from "../src/modules/trips/tripNormalize.js";
import { installFakeDb } from "./helpers/fakeDb.js";

const DAY = { id: 101, day_number: 1, date: "2026-12-14" };
const START = { name: "출발점", lat: 37.55, lng: 126.98 };

function stop(id, overrides = {}) {
  return {
    id, trip_day_id: DAY.id, day_number: 1, place_id: id + 100, name: `장소 ${id}`, category_key: "view",
    transport_type: "walk", lat: START.lat, lng: START.lng + (id - 200) * 0.001,
    arrival_time: "10:00:00", stay_minutes: 30, ...overrides,
  };
}

function setUp(t, { theme = {}, stops = [stop(201)], count = 1 } = {}) {
  const saved = { matrix: process.env.TRIPFLOW_MATRIX, fetch: globalThis.fetch, kakao: env.kakao.restApiKey };
  delete process.env.TRIPFLOW_MATRIX;
  t.after(() => {
    if (saved.matrix !== undefined) process.env.TRIPFLOW_MATRIX = saved.matrix;
    globalThis.fetch = saved.fetch;
    env.kakao.restApiKey = saved.kakao;
  });
  env.kakao.restApiKey = "";
  globalThis.fetch = async () => { throw new Error("offline"); };
  const trip = {
    id: 99, title: "T", destination: "서울", days: 1, start_date: DAY.date, end_date: DAY.date, status: "optimized",
    theme_json: { lunchTime: "12:00", dinnerTime: "18:30", travelRegion: "korea", startPoint: START, ...theme },
  };
  return installFakeDb((sql) => {
    if (/COUNT\(/.test(sql)) return [[{ count, total: count, stop_count: count, place_count: count }]];
    if (/FROM trips/.test(sql)) return [[trip]];
    if (/FROM trip_days/.test(sql)) return [[DAY]];
    if (/FROM trip_stops ts/.test(sql)) return [stops];
  });
}

const sqlOf = (calls) => calls.map((call) => (typeof call === "string" ? call : call.sql ?? ""));

test("an overseas trip never asks the Korean road data or its cache", async (t) => {
  const calls = setUp(t, { theme: { travelRegion: "japan" }, stops: [stop(201), stop(202)] });
  let requests = 0;
  globalThis.fetch = async () => { requests += 1; throw new Error("unexpected"); };
  await optimizeTripRoute(1, 99);
  assert.equal(requests, 0);
  assert.equal(sqlOf(calls).some((sql) => /travel_time_cache/.test(sql)), false);
});

test("travel times are cached only after the trip is committed", async (t) => {
  const calls = setUp(t);
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ code: "Ok", durations: [[0, 60], [60, 0]], distances: [[0, 90], [90, 0]] }),
  });
  await optimizeTripRoute(1, 99);
  const sql = sqlOf(calls);
  const commit = sql.findIndex((text) => /COMMIT/i.test(text));
  const write = sql.findIndex((text) => /INSERT INTO travel_time_cache/.test(text));
  assert.ok(commit >= 0 && write > commit, `commit ${commit}, cache write ${write}`);
});

test("a dinner at 21:00 keeps the day open for it", async (t) => {
  const calls = setUp(t, {
    theme: { dinnerTime: "21:00" },
    stops: [stop(201), stop(202, { category_key: "restaurant", stay_minutes: 60 }), stop(203, { category_key: "restaurant", stay_minutes: 60 })],
  });
  await optimizeTripRoute(1, 99);
  const arrivals = calls
    .filter((call) => /UPDATE trip_stops/.test(call.sql ?? "") && /arrival_time = \?/.test(call.sql))
    .map((call) => call.params[1]);
  assert.ok(arrivals.some((time) => time >= "19:45:00"), arrivals.join(", "));
});

test("the night's lodging stays the last lodging of its day", async (t) => {
  const calls = setUp(t, {
    stops: [stop(201), stop(202, { category_key: "lodging", stay_minutes: 1400 }), stop(203, { category_key: "lodging" })],
  });
  await optimizeTripRoute(1, 99);
  const order = new Map(calls
    .filter((call) => /UPDATE trip_stops/.test(call.sql ?? "") && /stop_order = \?/.test(call.sql))
    .map((call) => [call.params.at(-1), call.params[0]]));
  assert.ok(order.get(203) > order.get(202), JSON.stringify([...order]));
});

test("a provider that times out is asked once per trip", async (t) => {
  setUp(t, { stops: [201, 202, 203].map((id) => stop(id, { transport_type: "car", lng: START.lng + (id - 200) * 0.05 })) });
  env.kakao.restApiKey = "test";
  let kakao = 0;
  globalThis.fetch = async (url, init) => {
    if (!/kakao/.test(String(url))) throw new Error("offline");
    kakao += 1;
    assert.ok(init.signal instanceof AbortSignal);
    throw new DOMException("timed out", "TimeoutError");
  };
  await optimizeTripRoute(1, 99);
  assert.equal(kakao, 1);
});

test("a trip holds at most 100 places", async (t) => {
  assert.equal(getStopList(Array(100).fill({})).length, 100);
  assert.throws(() => getStopList(Array(101).fill({})), { status: 400 });
});

test("editing one stop, or what the route was computed from, makes the trip a draft again", async (t) => {
  for (const edit of [
    () => createTripStop(1, 99, { name: "새 장소", dayNumber: 1 }),
    () => updateTripStop(1, 99, 201, { stayMinutes: 90 }),
    () => deleteTripStop(1, 99, 201),
  ]) {
    const calls = setUp(t);
    await edit();
    assert.ok(sqlOf(calls).some((sql) => /UPDATE trips[\s\S]*status = 'draft'/.test(sql)), String(edit));
  }
  for (const [payload, status] of [[{ title: "새 이름" }, "optimized"], [{ startDate: "2026-12-20" }, "draft"], [{ startPoint: null }, "draft"]]) {
    const calls = setUp(t);
    await updateTrip(1, 99, payload);
    const update = calls.find((call) => /UPDATE trips/.test(call.sql ?? ""));
    assert.ok(update.params.includes(status), JSON.stringify(payload));
  }
});

test("names longer than their columns are cut instead of failing the save", async (t) => {
  const calls = setUp(t);
  const long = "가".repeat(300);
  await createTrip(1, { title: long, destination: long, stops: [{ name: long, dayNumber: 1 }] });
  const insert = (table) => calls.find((call) => new RegExp(`INSERT INTO ${table} `).test(call.sql ?? "")).params;
  assert.equal(insert("trips")[2].length, 120);
  assert.equal(insert("trips")[3].length, 100);
  assert.equal(insert("places")[1].length, 120);
});
