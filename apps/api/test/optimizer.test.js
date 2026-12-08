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

  // 6-stop crossed route: 2-opt must uncross and shorten the route.
  const crossed6 = [
    { id: 1, lat: 37.5, lng: 127.0 },
    { id: 2, lat: 37.54, lng: 127.04 },
    { id: 3, lat: 37.51, lng: 127.01 },
    { id: 4, lat: 37.53, lng: 127.03 },
    { id: 5, lat: 37.52, lng: 127.02 },
    { id: 6, lat: 37.55, lng: 127.05 },
  ];
  const optimized6 = optimizeRouteOrder(crossed6, { startAnchor: start, costGetter });
  assert.ok(totalDistanceOfOrder(optimized6, start) < totalDistanceOfOrder(crossed6, start));
  assert.deepEqual(
    optimized6.map((n) => n.id),
    [1, 3, 5, 4, 2, 6],
  );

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
  assert.ok(totalDistanceOfOrder(afterOrOpt) < totalDistanceOfOrder(line));
  assert.deepEqual(
    afterOrOpt.map((n) => n.id),
    ["a", "b", "c", "d", "e"],
  );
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
    assert.ok(
      analysisInsert.params[2] > 1 && analysisInsert.params[2] < 2.5,
      `expected distanceKm between 1 and 2.5, got ${analysisInsert.params[2]}`,
    );
  } finally {
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});

test("optimizer: short (<20m) distinct coordinates preserve positive distanceKm", () => {
  const from = { lat: 37.5445, lng: 127.0447 };
  const near = { lat: 37.54463, lng: 127.0447 }; // ~14m
  const leg = getTravelLeg(from, near, "walk");
  assert.ok(leg.distanceKm > 0, `expected positive distanceKm, got ${leg.distanceKm}`);
});

test("optimizer: 50-stop route without startAnchor stays within cost-call budget and never worsens initial order", () => {
  const stops50 = Array.from({ length: 50 }, (_, index) => ({
    id: index + 1,
    lat: 37.5 + index * 0.005,
    lng: 127.0 + ((index * 7) % 11) * 0.004,
    category_key: "view",
  }));

  let costCalls = 0;
  const countedCostGetter = (from, to) => {
    costCalls += 1;
    return getTravelLeg(from, to, "walk");
  };

  const startedAt = Date.now();
  const optimized = optimizeRouteOrder(stops50, { costGetter: countedCostGetter });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(optimized.length, 50);
  assert.ok(costCalls <= 10_000, `expected <= 10,000 cost calls for 50 stops, got ${costCalls}`);
  assert.ok(elapsedMs < 500, `expected < 500ms for 50 stops, got ${elapsedMs}ms`);
  assert.ok(totalDistanceOfOrder(optimized) <= totalDistanceOfOrder(stops50) + 1e-6);

  // Already-optimal 15-stop line must not degrade when > 10 branch runs.
  const sorted15 = Array.from({ length: 15 }, (_, index) => ({
    id: index + 1,
    lat: 37.5 + index * 0.01,
    lng: 127.0,
    category_key: "view",
  }));
  const after15 = optimizeRouteOrder(sorted15, {
    costGetter: (from, to) => getTravelLeg(from, to, "walk"),
  });
  assert.ok(totalDistanceOfOrder(after15) <= totalDistanceOfOrder(sorted15) + 1e-6);
});

test("optimizer: filters (0,0) and invalid anchors in optimizeRouteOrder, optimizeDayRoute, and buildDayBuckets", () => {
  const validA = { id: 1, lat: 37.55, lng: 126.98, category_key: "view" };
  const validB = { id: 2, lat: 37.56, lng: 126.99, category_key: "view" };
  const zeroStop = { id: 3, lat: 0, lng: 0, category_key: "cafe" };

  const ordered = optimizeRouteOrder([zeroStop, validA, validB], {
    startAnchor: { lat: 0, lng: 0 },
    endAnchor: { lat: 999, lng: 0 },
  });
  assert.equal(ordered.length, 3);
  assert.equal(ordered[ordered.length - 1].id, 3);

  const dayResult = optimizeDayRoute([zeroStop, validA, validB], {
    transportType: "walk",
    startAnchor: { lat: 0, lng: 0 },
  });
  const dayDistance =
    dayResult.startLeg.distanceKm +
    dayResult.legs.reduce((sum, leg) => sum + leg.distanceKm, 0) +
    dayResult.endLeg.distanceKm;
  assert.ok(dayDistance < 5, `expected (0,0) excluded from dayResult distance, got ${dayDistance}`);

  const buckets = buildDayBuckets(
    [zeroStop, validA, validB],
    [
      { id: 1, day_number: 1 },
      { id: 2, day_number: 2 },
    ],
    { lat: 0, lng: 0 },
  );
  assert.equal(buckets.reduce((sum, b) => sum + b.stops.length, 0), 3);
});

test("optimizer: optimizeDayRoute pins last lodging when multiple lodgings exist on a day", () => {
  const stops = [
    { id: 1, lat: 37.51, lng: 127.0, category_key: "view" },
    { id: 2, lat: 37.52, lng: 127.0, category_key: "lodging" },
    { id: 3, lat: 37.58, lng: 127.0, category_key: "view" },
    { id: 4, lat: 37.53, lng: 127.0, category_key: "lodging" },
  ];
  const dayResult = optimizeDayRoute(stops, { transportType: "walk" });
  assert.equal(dayResult.orderedNodes[dayResult.orderedNodes.length - 1].id, 4);
});

test("optimizer: optimizeCarDay uses car cost on cluster boundary legs", () => {
  // Cluster 1 at (37.50, 127.00); Cluster 2 (~15km north) has two stops 0.3km apart,
  // where exit direction matters when returning toward next cluster / endAnchor south-east.
  const startAnchor = { id: "S", lat: 37.5, lng: 127.0 };
  const c1a = { id: 1, lat: 37.5, lng: 127.0, category_key: "view" };
  const c2a = { id: 2, lat: 37.63, lng: 127.0, category_key: "view" };
  const c2b = { id: 3, lat: 37.633, lng: 127.003, category_key: "view" };
  const endAnchor = { id: "E", lat: 37.65, lng: 127.01 };

  const res = optimizeDayRoute([c1a, c2b, c2a], {
    transportType: "car",
    startAnchor,
    endAnchor,
  });
  const ids = res.orderedNodes.map((n) => n.id);
  // c2a is closer to c1a and c2b is closer to endAnchor, so order should be [1, 2, 3].
  assert.deepEqual(ids, [1, 2, 3]);
});

test("optimizer: optimizeTripRoute never increases total distance over existing route and preserves day lodgings", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  env.kakao.restApiKey = "";
  env.googleMaps.serverApiKey = "";

  try {
    // Case A: meal/cafe detour that would increase distance by <=20min travel time must not increase total distance.
    // Original order: S(0) -> ViewA(37.55,126.97) -> Restaurant(37.56,126.97) -> ViewB(37.57,126.97) -> ViewC(37.58,126.97)
    // Wait: make Restaurant far north at 37.60 so moving it to lunch slot (slot 1) creates backtracking and increases distance.
    const stopsDetour = [
      {
        id: 1,
        trip_day_id: 11,
        day_number: 1,
        arrival_time: "10:00:00",
        leave_time: "11:00:00",
        stay_minutes: 60,
        transport_type: "subway",
        category_key: "view",
        category_label: "view",
        is_forked: 0,
        name: "A",
        address: "서울",
        lat: 37.55,
        lng: 126.97,
      },
      {
        id: 2,
        trip_day_id: 11,
        day_number: 1,
        arrival_time: "11:20:00",
        leave_time: "12:20:00",
        stay_minutes: 60,
        transport_type: "subway",
        category_key: "view",
        category_label: "view",
        is_forked: 0,
        name: "B",
        address: "서울",
        lat: 37.56,
        lng: 126.97,
      },
      {
        id: 3,
        trip_day_id: 11,
        day_number: 1,
        arrival_time: "12:40:00",
        leave_time: "13:40:00",
        stay_minutes: 60,
        transport_type: "subway",
        category_key: "view",
        category_label: "view",
        is_forked: 0,
        name: "C",
        address: "서울",
        lat: 37.57,
        lng: 126.97,
      },
      {
        id: 4,
        trip_day_id: 11,
        day_number: 1,
        arrival_time: "14:00:00",
        leave_time: "15:00:00",
        stay_minutes: 60,
        transport_type: "subway",
        category_key: "restaurant",
        category_label: "restaurant",
        is_forked: 0,
        name: "R",
        address: "서울",
        lat: 37.58,
        lng: 126.97,
      },
    ];
    const startPt = { name: "Start", lat: 37.54, lng: 126.97 };
    const origDist = totalDistanceOfOrder(stopsDetour, startPt);

    const callsA = installFakeDb((sql) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 50,
          days: 1,
          theme_json: JSON.stringify({ travelRegion: "korea", startPoint: startPt, lunchTime: "12:00", dinnerTime: "18:30" }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) return [[{ id: 11, day_number: 1 }]];
      if (/FROM trip_stops ts/.test(sql)) return [[...stopsDetour]];
      return [[]];
    });

    await optimizeTripRoute(1, 50);
    const insertA = callsA.find((c) => /INSERT INTO trip_analyses/.test(c.sql));
    assert.ok(insertA);
    assert.ok(
      insertA.params[2] <= Number(origDist.toFixed(2)),
      `expected optimized distance ${insertA.params[2]} <= original ${origDist.toFixed(2)}`,
    );

    // Case B: 2-day trip with a lodging stop on each day — day lodgings must stay on their original days.
    const twoDayStops = [
      {
        id: 101,
        trip_day_id: 21,
        day_number: 1,
        arrival_time: "10:00:00",
        leave_time: "11:00:00",
        stay_minutes: 60,
        transport_type: "walk",
        category_key: "view",
        category_label: "view",
        is_forked: 0,
        name: "NorthView",
        address: "",
        lat: 37.7,
        lng: 127.0,
      },
      {
        id: 102,
        trip_day_id: 21,
        day_number: 1,
        arrival_time: "18:00:00",
        leave_time: "19:00:00",
        stay_minutes: 60,
        transport_type: "walk",
        category_key: "lodging",
        category_label: "lodging",
        is_forked: 0,
        name: "Day1Hotel",
        address: "",
        lat: 37.71,
        lng: 127.0,
      },
      {
        id: 103,
        trip_day_id: 22,
        day_number: 2,
        arrival_time: "10:00:00",
        leave_time: "11:00:00",
        stay_minutes: 60,
        transport_type: "walk",
        category_key: "view",
        category_label: "view",
        is_forked: 0,
        name: "SouthView",
        address: "",
        lat: 37.5,
        lng: 127.0,
      },
      {
        id: 104,
        trip_day_id: 22,
        day_number: 2,
        arrival_time: "18:00:00",
        leave_time: "19:00:00",
        stay_minutes: 60,
        transport_type: "walk",
        category_key: "lodging",
        category_label: "lodging",
        is_forked: 0,
        name: "Day2Hotel",
        address: "",
        lat: 37.51,
        lng: 127.0,
      },
    ];
    const callsB = installFakeDb((sql) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 51,
          days: 2,
          theme_json: JSON.stringify({
            travelRegion: "korea",
            startPoint: { name: "SouthStart", lat: 37.49, lng: 127.0 },
          }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) {
        return [[{ id: 21, day_number: 1 }, { id: 22, day_number: 2 }]];
      }
      if (/FROM trip_stops ts/.test(sql)) return [[...twoDayStops]];
      return [[]];
    });

    await optimizeTripRoute(1, 51);
    const dayMoveUpdates = callsB.filter((c) => /UPDATE trip_stops\s+SET trip_day_id = \?/.test(c.sql));
    assert.ok(
      !dayMoveUpdates.some((u) => u.params[1] === 102 && u.params[0] !== 21),
      "Day 1 lodging must not be reassigned to another day",
    );
    assert.ok(
      !dayMoveUpdates.some((u) => u.params[1] === 104 && u.params[0] !== 22),
      "Day 2 lodging must not be reassigned to another day",
    );
  } finally {
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});

test("optimizer F1: compares candidate vs original using provider road distance and keeps shorter original (3km vs 32km)", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  const prevFetch = globalThis.fetch;
  env.kakao.restApiKey = "test-kakao-key";
  env.googleMaps.serverApiKey = "";

  const startPoint = { name: "Start", lat: 37.5, lng: 127.0 };
  const stopA = {
    id: 1,
    trip_day_id: 11,
    day_number: 1,
    arrival_time: "10:00:00",
    leave_time: "11:00:00",
    stay_minutes: 60,
    transport_type: "car",
    category_key: "view",
    category_label: "view",
    is_forked: 0,
    name: "FarA",
    address: "서울",
    lat: 37.54,
    lng: 127.0,
  };
  const stopB = {
    id: 2,
    trip_day_id: 11,
    day_number: 1,
    arrival_time: "11:30:00",
    leave_time: "12:30:00",
    stay_minutes: 60,
    transport_type: "car",
    category_key: "view",
    category_label: "view",
    is_forked: 0,
    name: "NearB",
    address: "서울",
    lat: 37.52,
    lng: 127.0,
  };

  // Straight-line prefers Start -> NearB(37.52) -> FarA(37.54) (~4.4km),
  // whereas road distance is 3km for Start -> FarA -> NearB and 32km for Start -> NearB -> FarA.
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    const origin = parsed.searchParams.get("origin") ?? "";
    const destination = parsed.searchParams.get("destination") ?? "";
    const originLat = Number(origin.split(",")[1]);
    const destLat = Number(destination.split(",")[1]);

    let meters = 1000;
    if (Math.abs(originLat - 37.5) < 1e-4 && Math.abs(destLat - 37.54) < 1e-4) {
      meters = 1000;
    } else if (Math.abs(originLat - 37.54) < 1e-4 && Math.abs(destLat - 37.52) < 1e-4) {
      meters = 2000;
    } else if (Math.abs(originLat - 37.5) < 1e-4 && Math.abs(destLat - 37.52) < 1e-4) {
      meters = 16000;
    } else if (Math.abs(originLat - 37.52) < 1e-4 && Math.abs(destLat - 37.54) < 1e-4) {
      meters = 16000;
    }

    return {
      ok: true,
      json: async () => ({
        routes: [
          {
            result_code: 0,
            summary: { distance: meters, duration: 300 },
            sections: [],
          },
        ],
      }),
    };
  };

  try {
    const calls = installFakeDb((sql) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 77,
          days: 1,
          theme_json: JSON.stringify({ travelRegion: "korea", startPoint }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) return [[{ id: 11, day_number: 1 }]];
      if (/FROM trip_stops ts/.test(sql)) return [[stopA, stopB]];
      return [[]];
    });

    const ok = await optimizeTripRoute(1, 77);
    assert.equal(ok, true);

    const analysisInsert = calls.find((c) => /INSERT INTO trip_analyses/.test(c.sql));
    assert.ok(analysisInsert);
    assert.equal(analysisInsert.params[2], 3);

    const stopUpdates = calls.filter((c) => /UPDATE trip_stops\s+SET\s+stop_order = \?/i.test(c.sql));
    const orderByStopId = new Map(stopUpdates.map((u) => [u.params[9], u.params[0]]));
    assert.equal(orderByStopId.get(1), 1, "original first stop FarA must remain first");
    assert.equal(orderByStopId.get(2), 2, "original second stop NearB must remain second");
  } finally {
    globalThis.fetch = prevFetch;
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});

test("optimizer F2: preserves original departure and arrival lodgings across 2-day redistribution", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  env.kakao.restApiKey = "";
  env.googleMaps.serverApiKey = "";

  const stops = [
    {
      id: 301,
      trip_day_id: 21,
      day_number: 1,
      arrival_time: "09:00:00",
      leave_time: "09:30:00",
      stay_minutes: 30,
      transport_type: "walk",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "StartHotel",
      address: "",
      lat: 37.55,
      lng: 127.0,
    },
    {
      id: 302,
      trip_day_id: 21,
      day_number: 1,
      arrival_time: "11:00:00",
      leave_time: "12:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "ViewNorth",
      address: "",
      lat: 37.65,
      lng: 127.0,
    },
    {
      id: 303,
      trip_day_id: 21,
      day_number: 1,
      arrival_time: "19:00:00",
      leave_time: "20:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "EndHotel",
      address: "",
      lat: 37.56,
      lng: 127.0,
    },
    {
      id: 304,
      trip_day_id: 22,
      day_number: 2,
      arrival_time: "10:00:00",
      leave_time: "11:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "ViewSouth",
      address: "",
      lat: 37.5,
      lng: 127.0,
    },
    {
      id: 305,
      trip_day_id: 22,
      day_number: 2,
      arrival_time: "19:00:00",
      leave_time: "20:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "Day2Hotel",
      address: "",
      lat: 37.66,
      lng: 127.0,
    },
  ];

  try {
    const dayByStopId = new Map(stops.map((s) => [s.id, s.trip_day_id]));
    const orderByStopId = new Map();

    installFakeDb((sql, params) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 78,
          days: 2,
          theme_json: JSON.stringify({
            travelRegion: "korea",
            startPoint: { name: "Start", lat: 37.49, lng: 127.0 },
          }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) {
        return [[{ id: 21, day_number: 1 }, { id: 22, day_number: 2 }]];
      }
      if (/FROM trip_stops ts/.test(sql)) return [[...stops]];
      if (/UPDATE trip_stops\s+SET trip_day_id = \?/i.test(sql)) {
        dayByStopId.set(params[1], params[0]);
      }
      if (/UPDATE trip_stops\s+SET\s+stop_order = \?/i.test(sql)) {
        orderByStopId.set(params[9], params[0]);
      }
      return [[]];
    });

    const ok = await optimizeTripRoute(1, 78);
    assert.equal(ok, true);

    assert.equal(dayByStopId.get(301), 21, "StartHotel must stay on day 1");
    assert.equal(dayByStopId.get(303), 21, "EndHotel must stay on day 1");
    assert.equal(dayByStopId.get(304), 21, "ViewSouth should move to day 1");
    assert.equal(dayByStopId.get(302), 22, "ViewNorth should move to day 2");
    assert.equal(dayByStopId.get(305), 22, "Day2Hotel must stay on day 2");

    assert.equal(orderByStopId.get(301), 1, "StartHotel must remain first stop on day 1");
    assert.equal(orderByStopId.get(304), 2, "ViewSouth should be between StartHotel and EndHotel");
    assert.equal(orderByStopId.get(303), 3, "EndHotel must remain last stop on day 1");
    assert.equal(orderByStopId.get(305), 2, "Day2Hotel must remain last stop on day 2");
  } finally {
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});

test("optimizer G1: compares road distance even when stop order is unchanged if transport mode changes", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  const prevFetch = globalThis.fetch;
  env.kakao.restApiKey = "test-kakao-key";
  env.googleMaps.serverApiKey = "";

  const startPoint = { name: "Start", lat: 37.49, lng: 127.0 };
  const stops = [
    {
      id: 401,
      trip_day_id: 31,
      day_number: 1,
      arrival_time: "09:00:00",
      leave_time: "10:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "View1",
      address: "서울",
      lat: 37.5,
      lng: 127.0,
    },
    {
      id: 402,
      trip_day_id: 31,
      day_number: 1,
      arrival_time: "10:30:00",
      leave_time: "11:30:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "HotelMid",
      address: "서울",
      lat: 37.51,
      lng: 127.0,
    },
    {
      id: 403,
      trip_day_id: 31,
      day_number: 1,
      arrival_time: "12:00:00",
      leave_time: "13:00:00",
      stay_minutes: 60,
      transport_type: "car",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "View2",
      address: "서울",
      lat: 37.52,
      lng: 127.0,
    },
    {
      id: 404,
      trip_day_id: 31,
      day_number: 1,
      arrival_time: "13:30:00",
      leave_time: "14:30:00",
      stay_minutes: 60,
      transport_type: "car",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "View3",
      address: "서울",
      lat: 37.53,
      lng: 127.0,
    },
    {
      id: 405,
      trip_day_id: 31,
      day_number: 1,
      arrival_time: "18:00:00",
      leave_time: "19:00:00",
      stay_minutes: 60,
      transport_type: "bus",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "HotelEnd",
      address: "서울",
      lat: 37.54,
      lng: 127.0,
    },
    {
      id: 406,
      trip_day_id: 32,
      day_number: 2,
      arrival_time: "10:00:00",
      leave_time: "11:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Day2View",
      address: "서울",
      lat: 37.8,
      lng: 127.0,
    },
  ];

  // Car road distance returns 20km per leg (making total ~80-100km), whereas walk is ~34km total.
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      routes: [
        {
          result_code: 0,
          summary: { distance: 20000, duration: 1200 },
          sections: [],
        },
      ],
    }),
  });

  try {
    const calls = installFakeDb((sql) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 79,
          days: 2,
          theme_json: JSON.stringify({ travelRegion: "korea", startPoint }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) {
        return [[{ id: 31, day_number: 1 }, { id: 32, day_number: 2 }]];
      }
      if (/FROM trip_stops ts/.test(sql)) return [[...stops]];
      return [[]];
    });

    const ok = await optimizeTripRoute(1, 79);
    assert.equal(ok, true);

    const analysisInsert = calls.find((c) => /INSERT INTO trip_analyses/.test(c.sql));
    assert.ok(analysisInsert);
    assert.ok(
      analysisInsert.params[2] < 50,
      `expected shorter walk-based original distance (<50km), got ${analysisInsert.params[2]}km`,
    );
  } finally {
    globalThis.fetch = prevFetch;
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});

test("optimizer G2: preserves departure lodging at position 1 when a day has only one lodging", async () => {
  const prevKakao = env.kakao.restApiKey;
  const prevGoogle = env.googleMaps.serverApiKey;
  env.kakao.restApiKey = "";
  env.googleMaps.serverApiKey = "";

  const stops = [
    {
      id: 501,
      trip_day_id: 41,
      day_number: 1,
      arrival_time: "09:00:00",
      leave_time: "09:30:00",
      stay_minutes: 30,
      transport_type: "walk",
      category_key: "lodging",
      category_label: "lodging",
      is_forked: 0,
      name: "DepartureHotel",
      address: "",
      lat: 37.5,
      lng: 127.0,
    },
    {
      id: 502,
      trip_day_id: 41,
      day_number: 1,
      arrival_time: "11:00:00",
      leave_time: "12:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Day1Spot",
      address: "",
      lat: 37.55,
      lng: 127.0,
    },
    {
      id: 503,
      trip_day_id: 42,
      day_number: 2,
      arrival_time: "10:00:00",
      leave_time: "11:00:00",
      stay_minutes: 60,
      transport_type: "walk",
      category_key: "view",
      category_label: "view",
      is_forked: 0,
      name: "Day2Spot",
      address: "",
      lat: 37.48,
      lng: 127.0,
    },
  ];

  try {
    const dayByStopId = new Map(stops.map((s) => [s.id, s.trip_day_id]));
    const orderByStopId = new Map();

    installFakeDb((sql, params) => {
      if (/SELECT id, days, theme_json/.test(sql)) {
        return [[{
          id: 80,
          days: 2,
          theme_json: JSON.stringify({
            travelRegion: "korea",
            startPoint: { name: "Start", lat: 37.56, lng: 127.0 },
          }),
        }]];
      }
      if (/FROM trip_days/.test(sql)) {
        return [[{ id: 41, day_number: 1 }, { id: 42, day_number: 2 }]];
      }
      if (/FROM trip_stops ts/.test(sql)) return [[...stops]];
      if (/UPDATE trip_stops\s+SET trip_day_id = \?/i.test(sql)) {
        dayByStopId.set(params[1], params[0]);
      }
      if (/UPDATE trip_stops\s+SET\s+stop_order = \?/i.test(sql)) {
        orderByStopId.set(params[9], params[0]);
      }
      return [[]];
    });

    const ok = await optimizeTripRoute(1, 80);
    assert.equal(ok, true);

    assert.equal(dayByStopId.get(501), 41, "DepartureHotel must stay on day 1");
    assert.equal(orderByStopId.get(501), 1, "DepartureHotel must remain first stop on day 1");
    assert.equal(orderByStopId.get(502), 2, "Day1Spot must remain second stop on day 1");
  } finally {
    env.kakao.restApiKey = prevKakao;
    env.googleMaps.serverApiKey = prevGoogle;
  }
});
