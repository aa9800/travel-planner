import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPlaceProfiles } from "../src/modules/places/placeProfile.js";

// rows by table; records every query.
function fakeConnection({ places = [], hours = [] }) {
  const calls = [];
  return {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      const ids = params[0].map(String);
      if (/FROM places p/.test(sql)) {
        return [places.filter((row) => ids.includes(String(row.id)))];
      }
      if (/FROM place_opening_hours/.test(sql)) {
        return [hours.filter((row) => ids.includes(String(row.place_id)))];
      }
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

test("returns the contract shape with hours only for known places", async () => {
  const connection = fakeConnection({
    places: [
      { id: 1796690791350738, category_key: "restaurant", cuisine: "bbq", meal_fit: "dinner,bar", typical_stay_minutes: 90, hours_known: 1 },
      { id: 22001, category_key: "attraction", cuisine: null, meal_fit: null, typical_stay_minutes: 90, hours_known: 0 },
      { id: 22002, category_key: "cafe", cuisine: null, meal_fit: null, typical_stay_minutes: null, hours_known: null },
    ],
    hours: [
      { place_id: 1796690791350738, weekday: 0, open_minute: 660, close_minute: 900 },
      { place_id: 1796690791350738, weekday: 0, open_minute: 1020, close_minute: 1560 },
      { place_id: 22001, weekday: 1, open_minute: 600, close_minute: 1080 },
    ],
  });

  const profiles = await loadPlaceProfiles(connection, ["1796690791350738", 22001, "22002", "99"]);

  assert.deepEqual(profiles.get("1796690791350738"), {
    placeId: "1796690791350738",
    categoryKey: "restaurant",
    cuisine: "bbq",
    mealFit: ["dinner", "bar"],
    typicalStayMinutes: 90,
    hoursKnown: true,
    openingHours: [
      { weekday: 0, open: 660, close: 900 },
      { weekday: 0, open: 1020, close: 1560 },
    ],
  });
  assert.deepEqual(profiles.get("22001").openingHours, []);
  assert.equal(profiles.get("22001").hoursKnown, false);
  assert.deepEqual(profiles.get("22002"), {
    placeId: "22002",
    categoryKey: "cafe",
    cuisine: null,
    mealFit: [],
    typicalStayMinutes: null,
    hoursKnown: false,
    openingHours: [],
  });
  assert.equal(profiles.has("99"), false);
  assert.deepEqual(connection.calls[1].params, [["1796690791350738"]]);
});

test("meal_fit as a Set keeps the contract order", async () => {
  const connection = fakeConnection({
    places: [{ id: 5, category_key: "cafe", cuisine: "brunch", meal_fit: new Set(["lunch", "brunch"]), typical_stay_minutes: 75, hours_known: 0 }],
  });
  const profiles = await loadPlaceProfiles(connection, [5]);
  assert.deepEqual(profiles.get("5").mealFit, ["brunch", "lunch"]);
  assert.equal(connection.calls.length, 1);
});

test("no valid ids sends no query", async () => {
  const connection = fakeConnection({});
  const profiles = await loadPlaceProfiles(connection, ["", "abc", -3, null, "0"]);
  assert.equal(profiles.size, 0);
  assert.equal(connection.calls.length, 0);
  assert.equal((await loadPlaceProfiles(connection, undefined)).size, 0);
});

test("duplicate ids are queried once", async () => {
  const connection = fakeConnection({ places: [{ id: 7, category_key: "view", hours_known: 0 }] });
  await loadPlaceProfiles(connection, [7, "7", " 7 "]);
  assert.deepEqual(connection.calls[0].params, [["7"]]);
});
