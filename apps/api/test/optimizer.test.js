import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { env } = await import("../src/config/env.js");
const {
  haversineDistanceKm,
  getTravelLeg,
  twoOptRoute,
  orOptRoute,
  optimizeRouteOrder,
  optimizeDayRoute,
  getDayTargets,
  buildDayBuckets,
  optimizeTripRoute,
} = await import("../src/modules/trips/trips.optimizer.js");

function totalDistanceOfOrder(nodes, startAnchor = null, endAnchor = null) {
  if (nodes.length === 0) return 0;
  let total = 0;
  if (startAnchor) total += haversineDistanceKm(startAnchor, nodes[0]);
  for (let i = 0; i < nodes.length - 1; i += 1) {
    total += haversineDistanceKm(nodes[i], nodes[i + 1]);
  }
  if (endAnchor) total += haversineDistanceKm(nodes[nodes.length - 1], endAnchor);
  return total;
}

function greedyNearestNeighbor(nodes, startAnchor) {
  const remaining = [...nodes];
  const ordered = [];
  let cursor = startAnchor ?? remaining.shift();
  if (!startAnchor && cursor) ordered.push(cursor);
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = haversineDistanceKm(cursor, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    cursor = next;
  }
  return ordered;
}

test("optimizer: handles empty and single-stop inputs safely", () => {
  const stop = { id: 1, name: "A", lat: 37.55, lng: 126.98, category_key: "view" };
  assert.deepEqual(optimizeRouteOrder([]), []);
  assert.deepEqual(optimizeRouteOrder([stop]), [stop]);

  const emptyDay = optimizeDayRoute([]);
  assert.deepEqual(emptyDay.orderedNodes, []);
  assert.deepEqual(emptyDay.legs, []);

  const oneStopDay = optimizeDayRoute([stop], { transportType: "car" });
  assert.equal(oneStopDay.orderedNodes.length, 1);
  assert.equal(oneStopDay.orderedNodes[0].id, 1);

  assert.deepEqual(getDayTargets(0, 3), [0, 0, 0]);
  assert.deepEqual(getDayTargets(2, 3), [1, 1, 0]);
  assert.equal(
    getDayTargets(7, 3).reduce((sum, n) => sum + n, 0),
    7,
  );
  assert.equal(buildDayBuckets([], [{ id: 1 }, { id: 2 }]).length, 2);
});

test("optimizer: haversine handles identical and antipodal coordinates without NaN", () => {
  const p = { lat: 37.5665, lng: 126.978 };
  assert.equal(haversineDistanceKm(p, p), 0);
  const antipode = { lat: -37.5665, lng: -53.022 };
  const dist = haversineDistanceKm(p, antipode);
  assert.ok(Number.isFinite(dist) && dist > 19900 && dist < 20100);
});

test("optimizer: transport mode speeds differentiate walk, bus, subway, and car", () => {
  const from = { lat: 37.5445, lng: 127.0447 };
  const near = { lat: 37.54451, lng: 127.04471 };
  assert.equal(getTravelLeg(from, near, "car").minutes, 0);

  const far = { lat: 37.62, lng: 127.15 }; // ~12.5km
  const walk = getTravelLeg(from, far, "walk");
  const bus = getTravelLeg(from, far, "bus");
  const subway = getTravelLeg(from, far, "subway");
  const car = getTravelLeg(from, far, "car");

  assert.ok(walk.minutes > bus.minutes);
  assert.ok(bus.minutes > subway.minutes);
  assert.ok(car.distanceKm > 10);

  const veryShort = { lat: 37.5465, lng: 127.0467 }; // ~0.28km
  assert.equal(getTravelLeg(from, veryShort, "car").kind, "walk");
});

test("optimizer: 2-opt reverses tail segment and improves crossed 6-stop & 13-stop routes", () => {
  // 4 stops where reversing the last two stops shortens the route (previously blocked by j < length - 1 bug)
  const start = { id: "S", lat: 37.5, lng: 127.0 };
  const tailTest = [
    { id: 1, lat: 37.51, lng: 127.0 },
    { id: 2, lat: 37.53, lng: 127.0 },
    { id: 3, lat: 37.52, lng: 127.0 },
  ];
  const costGetter = (a, b) => getTravelLeg(a, b, "walk");
  const afterTwoOpt = twoOptRoute(tailTest, start, null, costGetter);
  assert.deepEqual(
    afterTwoOpt.map((n) => n.id),
    [1, 3, 2],
  );
  assert.ok(totalDistanceOfOrder(afterTwoOpt, start) < totalDistanceOfOrder(tailTest, start));

  // 13-stop zigzag route: optimizer must achieve <= greedy NN and strictly better than initial order
  const crossed13 = [
    { id: 1, lat: 37.5, lng: 127.0 },
    { id: 2, lat: 37.58, lng: 127.08 },
    { id: 3, lat: 37.51, lng: 127.01 },
    { id: 4, lat: 37.57, lng: 127.07 },
    { id: 5, lat: 37.52, lng: 127.02 },
    { id: 6, lat: 37.56, lng: 127.06 },
    { id: 7, lat: 37.53, lng: 127.03 },
    { id: 8, lat: 37.55, lng: 127.05 },
    { id: 9, lat: 37.54, lng: 127.04 },
    { id: 10, lat: 37.505, lng: 127.08 },
    { id: 11, lat: 37.575, lng: 127.01 },
    { id: 12, lat: 37.525, lng: 127.07 },
    { id: 13, lat: 37.565, lng: 127.02 },
  ];
  const greedy = greedyNearestNeighbor(crossed13, start);
  const optimized = optimizeRouteOrder(crossed13, { startAnchor: start, costGetter });
  const initialDist = totalDistanceOfOrder(crossed13, start);
  const greedyDist = totalDistanceOfOrder(greedy, start);
  const optimizedDist = totalDistanceOfOrder(optimized, start);

  assert.ok(optimizedDist <= greedyDist + 1e-6);
  assert.ok(optimizedDist < initialDist);

  // Or-opt improves a single misplaced stop inside a 5-stop line
  const line = [
    { id: "a", lat: 37.5, lng: 127.0 },
    { id: "d", lat: 37.56, lng: 127.0 },
    { id: "b", lat: 37.52, lng: 127.0 },
    { id: "c", lat: 37.54, lng: 127.0 },
    { id: "e", lat: 37.58, lng: 127.0 },
  ];
  const afterOrOpt = orOptRoute(line, null, null, costGetter);
  assert.ok(totalDistanceOfOrder(afterOrOpt) <= totalDistanceOfOrder(line));
});

test("optimizer: preserves fixed start, fixed end, and lodging end pins", () => {
  const start = { id: "anchor", lat: 37.5, lng: 127.0 };
  const stops = [
    { id: 10, name: "Middle Far", lat: 37.58, lng: 127.0, category_key: "view" },
    { id: 20, name: "Hotel", lat: 37.51, lng: 127.0, category_key: "lodging" },
    { id: 30, name: "Start Spot", lat: 37.55, lng: 127.0, category_key: "transport" },
    { id: 40, name: "Middle Near", lat: 37.53, lng: 127.0, category_key: "cafe" },
  ];

  const dayResult = optimizeDayRoute(stops, {
    transportType: "walk",
    startAnchor: start,
    fixedStartId: 30,
  });

  assert.equal(dayResult.orderedNodes[0].id, 30);
  assert.equal(dayResult.orderedNodes[dayResult.orderedNodes.length - 1].id, 20);
});

test("optimizer: day bucketing distributes stops across days without backtracking", () => {
  const startPoint = { lat: 37.5, lng: 127.0 };
  const stops = [
    { id: 1, lat: 37.51, lng: 127.0, category_key: "view" },
    { id: 2, lat: 37.52, lng: 127.0, category_key: "view" },
    { id: 3, lat: 37.6, lng: 127.0, category_key: "view" },
    { id: 4, lat: 37.61, lng: 127.0, category_key: "view" },
    { id: 5, lat: 37.7, lng: 127.0, category_key: "view" },
    { id: 6, lat: 37.71, lng: 127.0, category_key: "view" },
  ];
  const dayRows = [{ id: 11, day_number: 1 }, { id: 12, day_number: 2 }, { id: 13, day_number: 3 }];

  const buckets = buildDayBuckets(stops, dayRows, startPoint);
  const avgLat = (bucket) =>
    bucket.stops.reduce((sum, s) => sum + s.lat, 0) / bucket.stops.length;

  assert.deepEqual(
    buckets.map((b) => b.stops.length),
    [2, 2, 2],
  );
  assert.ok(avgLat(buckets[0]) < avgLat(buckets[1]));
  assert.ok(avgLat(buckets[1]) < avgLat(buckets[2]));
});

test("optimizer: optimizeTripRoute skips (0,0) coordinates from distance calculations", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  env.kakao.restApiKey = "";
  env.googleMaps.serverApiKey = "";

  try {
    const calls = installFakeDb((sql) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 99,
          days: 1,
          theme_json: JSON.stringify({
            travelRegion: "korea",
            startPoint: { name: "서울역", lat: 37.5547, lng: 126.9707 },
          }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) {
        return [[{ id: 101, day_number: 1 }]];
      }
      if (/FROM trip_stops ts/.test(sql)) {
        return [[
          {
            id: 201,
            trip_day_id: 101,
            day_number: 1,
            arrival_time: "10:00:00",
            leave_time: "11:00:00",
            stay_minutes: 60,
            transport_type: "walk",
            category_key: "view",
            category_label: "view",
            is_forked: 0,
            name: "남산타워",
            address: "서울",
            lat: 37.5512,
            lng: 126.9882,
          },
          {
            id: 202,
            trip_day_id: 101,
            day_number: 1,
            arrival_time: "11:30:00",
            leave_time: "12:30:00",
            stay_minutes: 60,
            transport_type: "walk",
            category_key: "cafe",
            category_label: "cafe",
            is_forked: 0,
            name: "좌표없는장소",
            address: "",
            lat: 0,
            lng: 0,
          },
        ]];
      }
      return [[]];
    });

    const ok = await optimizeTripRoute(1, 99);
    assert.equal(ok, true);

    const analysisInsert = calls.find((c) => /INSERT INTO trip_analyses/.test(c.sql));
    assert.ok(analysisInsert);
    assert.ok(analysisInsert.params[2] < 10, "zero-coordinate stop must not inflate distanceKm");
  } finally {
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});
