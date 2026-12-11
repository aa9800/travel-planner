import assert from "node:assert/strict";
import test from "node:test";
import { scheduleTrip } from "./index.js";
import { createRandom } from "./random.js";

function day(weekday = 0, startMinute = 600, endMinute = 1260) {
  return { date: `2027-01-0${4 + weekday}`, weekday, startMinute, endMinute };
}

function profile(openingHours, mealFit = []) {
  return { hoursKnown: true, openingHours, mealFit };
}

function inputFor(stops, options = {}) {
  const {
    days = [day()],
    startPoint = null,
    mode = "walk",
    prefs = {},
    leg = () => 0,
    walked,
  } = options;
  const ids = stops.map(({ id }) => String(id));
  if (startPoint) ids.unshift("start");
  const table = (value) => ids.map((from) => ids.map((to) => (from === to ? 0 : value(from, to))));
  return {
    days,
    startPoint,
    mode,
    stops: stops.map((stop) => ({
      lat: 37.5,
      lng: 127,
      categoryKey: "attraction",
      profile: null,
      stayMinutes: 30,
      ...stop,
    })),
    matrix: {
      ids,
      minutes: table(leg),
      km: table((from, to) => leg(from, to) / 12),
      ...(walked && { walkKm: table(walked) }),
    },
    prefs: { seed: 1, ...prefs },
  };
}

function assertPartition(input, result) {
  const ids = result.days
    .flatMap(({ stops }) => stops.map(({ id }) => id))
    .concat(result.unscheduled);
  assert.deepEqual(ids.slice().sort(), input.stops.map(({ id }) => id).sort());
  assert.equal(new Set(ids).size, ids.length);
}

function assertReplay(input, result) {
  const { matrix } = input;
  const walked = matrix.walkKm ?? (input.mode === "walk" ? matrix.km : null);
  const byId = new Map(input.stops.map((stop) => [stop.id, stop]));
  let previous = input.startPoint ? matrix.ids.indexOf("start") : -1;
  let totalTravel = 0;
  let totalWalk = 0;
  result.days.forEach(({ stops }, dayIndex) => {
    const { startMinute, endMinute, weekday } = input.days[dayIndex];
    let clock = startMinute;
    let dailyWalk = 0;
    for (const visit of stops) {
      const stop = byId.get(visit.id);
      const index = matrix.ids.indexOf(String(visit.id));
      const travel = matrix.minutes[previous]?.[index] ?? 0;
      const km = matrix.km[previous]?.[index] ?? 0;
      const stay = stop.stayMinutes ?? 60;
      const reach = clock + travel;
      const possibleStarts = [];
      if (stop.profile?.hoursKnown) {
        for (const hours of stop.profile.openingHours) {
          const previousWeekday = (weekday + 6) % 7;
          if (hours.weekday !== weekday && hours.weekday !== previousWeekday) continue;
          const offset = hours.weekday === previousWeekday ? -1440 : 0;
          const start = Math.max(reach, hours.open + offset);
          const close = hours.close + offset;
          if (start < close && start + stay <= close && start - reach <= 60)
            possibleStarts.push(start);
        }
      } else {
        possibleStarts.push(reach);
      }
      assert.equal(visit.travelMinutesFromPrev, travel);
      assert.equal(visit.kmFromPrev, km);
      assert.equal(visit.arrive, Math.min(...possibleStarts));
      assert.equal(visit.depart, visit.arrive + stay);
      assert.ok(visit.depart <= endMinute);
      if (stop.fixedDay) assert.equal(dayIndex + 1, stop.fixedDay);
      totalTravel += travel;
      dailyWalk += walked?.[previous]?.[index] ?? 0;
      clock = visit.depart;
      previous = index;
    }
    assert.ok(dailyWalk <= (input.prefs.maxWalkKmPerDay ?? (input.mode === "walk" ? 8 : 5)) + 1e-9);
    totalWalk += dailyWalk;
  });
  assert.equal(result.score.travelMinutes, totalTravel);
  assert.equal(result.score.walkKm, totalWalk);
}

test("waits up to 60 minutes for a stop that fits before closing", () => {
  const input = inputFor([
    { id: "museum", stayMinutes: null, profile: profile([{ weekday: 0, open: 660, close: 720 }]) },
    { id: "gallery", profile: profile([{ weekday: 0, open: 720, close: 780 }]) },
  ]);
  const result = scheduleTrip(input);
  assert.deepEqual(
    result.days[0].stops.map(({ id, arrive, depart }) => [id, arrive, depart]),
    [
      ["museum", 660, 720],
      ["gallery", 720, 750],
    ],
  );
  assert.equal(result.score.closedVisits, 0);
  assert.equal(
    result.notes.some(({ kind, stopId }) => kind === "wait" && stopId === "museum"),
    true,
  );
  assertPartition(input, result);
});

test("moves a stop to an open day and respects a conflicting fixed day", () => {
  const input = inputFor(
    [
      { id: "museum", profile: profile([{ weekday: 1, open: 600, close: 1200 }]) },
      { id: "fixed", fixedDay: 1, profile: profile([{ weekday: 1, open: 600, close: 1200 }]) },
    ],
    { days: [day(0), day(1)] },
  );
  const result = scheduleTrip(input);
  assert.deepEqual(
    result.days.map(({ stops }) => stops.map(({ id }) => id)),
    [[], ["museum"]],
  );
  assert.deepEqual(result.unscheduled, ["fixed"]);
  assert.ok(
    result.notes.some(
      ({ kind, day, stopId }) => kind === "closed_day" && day === 2 && stopId === "museum",
    ),
  );
  assertPartition(input, result);
});

test("uses the previous weekday's overnight opening and treats unknown hours as open", () => {
  const input = inputFor(
    [
      { id: "night", profile: profile([{ weekday: 6, open: 1320, close: 1500 }]) },
      { id: "unknown", profile: { hoursKnown: false, openingHours: [] } },
    ],
    { days: [day(0, 30, 150)] },
  );
  const result = scheduleTrip(input);
  assert.deepEqual(
    result.days[0].stops.map(({ id, arrive, depart }) => [id, arrive, depart]),
    [
      ["night", 30, 60],
      ["unknown", 60, 90],
    ],
  );
  assert.equal(result.score.closedVisits, 0);
});

test("replays directional start and carry-over legs across an empty day without adding a return leg", () => {
  const input = inputFor(
    [
      { id: 1, fixedDay: 1 },
      { id: 2, fixedDay: 3 },
    ],
    {
      days: [day(0), day(1), day(2)],
      startPoint: { lat: 37.5, lng: 127 },
      leg: (from, to) =>
        from === "start" && to === "1" ? 12 : from === "1" && to === "2" ? 24 : 99,
    },
  );
  const result = scheduleTrip(input);
  assert.deepEqual(
    result.days.map(({ stops }) => stops),
    [
      [{ id: 1, arrive: 612, depart: 642, travelMinutesFromPrev: 12, kmFromPrev: 1 }],
      [],
      [{ id: 2, arrive: 624, depart: 654, travelMinutesFromPrev: 24, kmFromPrev: 2 }],
    ],
  );
  assert.equal(result.score.travelMinutes, 36);
  assert.equal(result.score.walkKm, 3);
  assertPartition(input, result);
});

test("places lunch and dinner near preferences, with an afternoon cafe and separated restaurants", () => {
  const input = inputFor([
    { id: "museum", stayMinutes: 120 },
    { id: "garden", stayMinutes: 145 },
    { id: "market", stayMinutes: 190 },
    { id: "lunch", categoryKey: "restaurant", stayMinutes: 45 },
    { id: "dinner", categoryKey: "restaurant", stayMinutes: 45, profile: { mealFit: ["dinner"] } },
    { id: "cafe", categoryKey: "cafe", stayMinutes: 10 },
  ]);
  const result = scheduleTrip(input);
  const stops = result.days[0].stops;
  const lunch = stops.findIndex(({ id }) => id === "lunch");
  const dinner = stops.findIndex(({ id }) => id === "dinner");
  const cafe = stops.findIndex(({ id }) => id === "cafe");
  assert.equal(result.score.mealHits, 2);
  assert.equal(result.score.mealMisses, 0);
  assert.ok(Math.abs(stops[lunch].arrive - 720) <= 15);
  assert.ok(Math.abs(stops[dinner].arrive - 1110) <= 15);
  assert.ok(dinner - lunch > 1);
  assert.ok(cafe > lunch + 1 && cafe < dinner);
  assert.ok(Math.abs(stops[cafe].arrive - 915) <= 30);
  assert.deepEqual(
    result.notes.filter(({ kind }) => kind === "meal").map(({ stopId }) => stopId),
    ["lunch", "dinner"],
  );
  assert.deepEqual(result.unscheduled, []);
  assertPartition(input, result);
});

test("a bar-only profile does not satisfy lunch or dinner even in the restaurant category", () => {
  const input = inputFor(
    [
      { id: "lunch-bar", categoryKey: "restaurant", profile: { mealFit: ["bar"] }, fixedDay: 1 },
      { id: "dinner-bar", categoryKey: "restaurant", profile: { mealFit: ["bar"] }, fixedDay: 2 },
    ],
    { days: [day(0, 720, 780), day(1, 1110, 1170)] },
  );
  const result = scheduleTrip(input);
  assert.equal(result.score.mealHits, 0);
  assert.equal(result.score.mealMisses, 2);
  assert.deepEqual(result.unscheduled, []);
});

test("overlapping meal windows match a flexible stop to dinner when another only fits lunch", () => {
  const input = inputFor(
    [
      {
        id: "flexible",
        stayMinutes: 10,
        profile: profile([{ weekday: 0, open: 720, close: 730 }], ["lunch", "dinner"]),
      },
      {
        id: "lunch-only",
        stayMinutes: 10,
        profile: profile([{ weekday: 0, open: 740, close: 750 }], ["lunch"]),
      },
    ],
    { days: [day(0, 690, 810)], prefs: { lunchMinute: 720, dinnerMinute: 750 } },
  );
  const result = scheduleTrip(input);
  assert.equal(result.score.mealHits, 2);
  assert.deepEqual(
    result.notes.filter(({ kind }) => kind === "meal").map(({ stopId }) => stopId),
    ["lunch-only", "flexible"],
  );
});

test("uses walkKm for transit, rejects routes above the cap and falls back by mode", () => {
  const stops = [{ id: "A" }, { id: "B" }, { id: "C" }];
  const options = {
    mode: "transit",
    leg: () => 24,
    walked: (a, b) => (a === "B" || b === "B" ? 5 : 1),
    prefs: { maxWalkKmPerDay: 1.5 },
  };
  const input = inputFor(stops, options);
  const transit = scheduleTrip(input);
  assert.deepEqual(transit.unscheduled, ["B"]);
  assert.equal(transit.score.walkKm, 1);
  assert.equal(transit.score.travelMinutes, 24);
  assertPartition(input, transit);

  const walk = scheduleTrip(inputFor(stops, { ...options, mode: "walk", walked: undefined }));
  assert.equal(walk.unscheduled.length, 2);
  assert.equal(walk.score.walkKm, 0);
  const car = scheduleTrip(inputFor(stops, { ...options, mode: "car", walked: undefined }));
  assert.deepEqual(car.unscheduled, []);
  assert.equal(car.score.walkKm, 0);
});

test("redistributes visits to keep every day under the walking and end-time limits", () => {
  const input = inputFor([{ id: "A" }, { id: "B" }, { id: "C" }], {
    days: [day(0, 600, 690), day(1, 600, 690)],
    leg: () => 18,
    prefs: { maxWalkKmPerDay: 2 },
  });
  const result = scheduleTrip(input);
  assert.deepEqual(result.unscheduled, []);
  assert.deepEqual(result.days.map(({ stops }) => stops.length).sort(), [1, 2]);
  assertReplay(input, result);
});

test("returns impossible stops in input order and can return an empty itinerary", () => {
  const input = inputFor(
    [
      { id: "long", stayMinutes: 500 },
      { id: "closed", profile: profile([]) },
      { id: "too-early", profile: profile([{ weekday: 0, open: 661, close: 720 }]) },
      { id: "too-short", profile: profile([{ weekday: 0, open: 600, close: 629 }]) },
    ],
    { days: [day(0, 600, 720)] },
  );
  const result = scheduleTrip(input);
  assert.deepEqual(result.unscheduled, ["long", "closed", "too-early", "too-short"]);
  assert.deepEqual(result.days, [{ stops: [] }]);
  assert.equal(result.score.closedVisits, 0);
  assert.equal(result.score.overtimeMinutes, 0);
  assertPartition(input, result);
  assert.deepEqual(scheduleTrip(inputFor([])).days, [{ stops: [] }]);
});

function syntheticTrip(seed) {
  const random = createRandom(seed);
  const stops = Array.from({ length: 20 }, (_, index) => {
    const categoryKey = index < 7 ? "restaurant" : index < 10 ? "cafe" : "attraction";
    const stayMinutes = 25 + random.int(56);
    const openingHours = Array.from({ length: 3 }, (_, weekday) => ({
      weekday,
      open: categoryKey === "restaurant" ? 650 + random.int(40) : 540 + random.int(100),
      close: 1030 + random.int(260),
    })).filter(() => random.int(5) > 0);
    return {
      id: `p${index}`,
      categoryKey,
      stayMinutes,
      profile: index % 4 ? profile(openingHours) : null,
      ...(index % 9 === 0 && { fixedDay: 1 + random.int(3) }),
    };
  });
  const ids = ["start", ...stops.map(({ id }) => id)];
  const pairs = new Map(
    ids.map((from) => [from, new Map(ids.map((to) => [to, 2 + random.int(44)]))]),
  );
  return inputFor(stops, {
    days: [day(0), day(1), day(2)],
    mode: "transit",
    startPoint: seed % 2 ? { lat: 37.5, lng: 127 } : null,
    leg: (from, to) => pairs.get(from).get(to),
    walked: (from, to) => pairs.get(from).get(to) / 35,
    prefs: { seed },
  });
}

test("same seed and input produce identical results without mutating the input", () => {
  const input = syntheticTrip(1);
  const copy = structuredClone(input);
  const first = scheduleTrip(input);
  const second = scheduleTrip(input);
  assert.deepEqual(first, second);
  assert.deepEqual(input, copy);
  assertPartition(input, first);
});

test("20 stops × 3 days stay within 300 ms across development seeds 1–50", (t) => {
  const durations = [];
  for (let seed = 1; seed <= 50; seed += 1) {
    const input = syntheticTrip(seed);
    const before = performance.now();
    const result = scheduleTrip(input);
    durations.push(performance.now() - before);
    assertPartition(input, result);
    assertReplay(input, result);
    assert.equal(result.score.closedVisits, 0, `seed ${seed}`);
    assert.equal(result.score.overtimeMinutes, 0, `seed ${seed}`);
  }
  durations.sort((a, b) => a - b);
  const median = (durations[24] + durations[25]) / 2;
  const max = durations[49];
  t.diagnostic(`n=50 median=${median.toFixed(2)} ms max=${max.toFixed(2)} ms`);
  assert.ok(max <= 300, `max=${max.toFixed(2)} ms`);
});
