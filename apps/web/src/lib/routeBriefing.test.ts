import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlannerStop } from "@travel/shared";
import type { PlannerRouteSegment } from "@/lib/tripsApi";
import { buildRouteBriefing } from "./routeBriefing.ts";

const stop = (id: string, travelMinutes: number, distanceKm: number) =>
  ({ id, name: id, travelMinutes, distanceKm }) as PlannerStop;

const segment = (label: string, travelMinutes: number, distanceKm: number) =>
  ({ id: label, label, mode: "car", travelMinutes, distanceKm, path: [] }) as PlannerRouteSegment;

test("sums the day's segments and picks the longest leg by time", () => {
  const briefing = buildRouteBriefing({
    stops: [stop("A", 0, 0), stop("B", 0, 0)],
    routeSegments: [segment("S → A", 20, 8.5), segment("A → B", 55, 31.2)],
    startPoint: { name: "Hotel", address: "", lat: 1, lng: 1 },
    carriedOver: true,
  });

  assert.equal(briefing.stopCount, 2);
  assert.equal(briefing.travel?.minutes, 75);
  assert.ok(Math.abs((briefing.travel?.distanceKm ?? 0) - 39.7) < 1e-9);
  assert.deepEqual(briefing.longestLeg, { label: "A → B", distanceKm: 31.2, minutes: 55 });
  assert.deepEqual(briefing.start, { name: "Hotel", carriedOver: true });
});

test("falls back to stop legs and skips the longest leg without segments", () => {
  const briefing = buildRouteBriefing({
    stops: [stop("A", 10, 2), stop("B", 30, 5)],
    routeSegments: [],
    startPoint: null,
    carriedOver: false,
  });

  assert.deepEqual(briefing.travel, { distanceKm: 7, minutes: 40 });
  assert.equal(briefing.longestLeg, null);
  assert.equal(briefing.start, null);
});

test("does not name a longest leg when only one leg exists", () => {
  const briefing = buildRouteBriefing({
    stops: [stop("A", 0, 0)],
    routeSegments: [segment("S → A", 20, 8)],
    startPoint: { name: "Hotel", address: "", lat: 1, lng: 1 },
    carriedOver: false,
  });

  assert.equal(briefing.longestLeg, null);
});

test("reports no travel when every leg is zero", () => {
  const briefing = buildRouteBriefing({
    stops: [stop("A", 0, 0)],
    routeSegments: [],
    startPoint: null,
    carriedOver: false,
  });

  assert.equal(briefing.travel, null);
});
