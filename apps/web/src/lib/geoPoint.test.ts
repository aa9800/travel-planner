import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPoint, numberStopsByDay } from "./geoPoint.ts";

test("a place saved by name only has no map point", () => {
  assert.equal(hasPoint({ lat: 0, lng: 0 }), false);
  assert.equal(hasPoint({ lat: null, lng: 127 }), false);
  assert.equal(hasPoint({ lat: 37.5, lng: 127 }), true);
});

test("pin numbers restart each day", () => {
  const numbers = numberStopsByDay([
    { id: "a", dayNumber: 1 }, { id: "b", dayNumber: 1 }, { id: "c", dayNumber: 2 },
  ]);
  assert.deepEqual([...numbers], [["a", 1], ["b", 2], ["c", 1]]);
});
