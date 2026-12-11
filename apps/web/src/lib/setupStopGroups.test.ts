import assert from "node:assert/strict";
import { test } from "node:test";
import { getSetupDayGroups, isSetupDayOpen } from "./setupStopGroups.ts";

test("setup groups retain day order, saved stop order, and fixed counts", () => {
  const stops = [
    { id: "auto", categoryKey: "activity", stopOrder: 1 },
    { id: "day-2-fixed", categoryKey: "activity", dayNumber: 2, dayLocked: 1, stopOrder: 2 },
    { id: "day-2-assigned", categoryKey: "activity", dayNumber: 2, dayLocked: 0, stopOrder: 1 },
    { id: "lodging", categoryKey: "lodging" },
    { id: "obsolete-assignment", categoryKey: "activity", dayNumber: 5, dayLocked: 0, stopOrder: 2 },
    { id: "out-of-range-lock", categoryKey: "activity", dayNumber: 5, dayLocked: 1 },
  ] as const;

  assert.deepEqual(getSetupDayGroups(stops, 3).map(({ day, stops, fixedCount }) => ({
    day, ids: stops.map(({ id }) => id), fixedCount,
  })), [
    { day: 1, ids: ["lodging"], fixedCount: 1 },
    { day: 2, ids: ["day-2-assigned", "day-2-fixed"], fixedCount: 1 },
    { day: 3, ids: [], fixedCount: 0 },
    { day: 5, ids: ["out-of-range-lock"], fixedCount: 1 },
    { day: undefined, ids: ["auto", "obsolete-assignment"], fixedCount: 0 },
  ]);
});

test("setup opens populated groups by default and respects a manual toggle", () => {
  assert.equal(isSetupDayOpen(0), false);
  assert.equal(isSetupDayOpen(2), true);
  assert.equal(isSetupDayOpen(2, false), false);
  assert.equal(isSetupDayOpen(0, true), true);
});
