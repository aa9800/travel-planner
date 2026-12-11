// Timeline simulation of one day: arrival, departure, travel and walking for an ordered stop list.
import { MAX_WAIT_FOR_OPENING_MINUTES } from "./constants.js";
import { mealWaitStart } from "./meals.js";
import { earliestVisitStart } from "./openingHours.js";

// order: place indices; anchor: matrix index the day starts from, or -1 (start at the first stop).
// Visits can wait for a meal window or opening time. A visit outside opening hours is marked closed.
export function simulateDay(model, dayIndex, order, anchor) {
  const day = model.days[dayIndex];
  const { places, minutes, km, walkKm: walkTable, prefs } = model;
  const count = order.length;
  const visits = new Array(count);
  let clock = day.startMinute;
  let previous = anchor;
  let travelMinutes = 0;
  let walkKm = 0;
  let waitMinutes = 0;
  let closedVisits = 0;

  for (let position = 0; position < count; position += 1) {
    const place = places[order[position]];
    const target = place.matrixIndex;
    let legMinutes = 0;
    let legKm = 0;
    let legWalkKm = 0;
    if (previous >= 0) {
      legMinutes = minutes[previous][target];
      legKm = km[previous][target];
      legWalkKm = walkTable ? walkTable[previous][target] : 0;
    }
    const reached = clock + legMinutes;
    const intervals = place.intervals === null ? null : place.intervals[day.weekday];
    const mealStart = mealWaitStart(
      reached,
      place.stay,
      intervals,
      day.endMinute,
      place.canWaitForLunch ? prefs.lunchMinute : null,
      place.fitsDinner ? prefs.dinnerMinute : null,
    );
    const { start, closed } =
      mealStart === null
        ? earliestVisitStart(intervals, reached, place.stay, MAX_WAIT_FOR_OPENING_MINUTES)
        : { start: mealStart, closed: false };
    const wait = start - reached;
    visits[position] = {
      placeIndex: order[position],
      arrive: start,
      depart: start + place.stay,
      travelMinutes: legMinutes,
      km: legKm,
      wait,
      isMealWait: mealStart !== null,
      closed,
    };
    travelMinutes += legMinutes;
    walkKm += legWalkKm;
    waitMinutes += wait;
    if (closed) closedVisits += 1;
    clock = start + place.stay;
    previous = target;
  }

  return {
    visits,
    travelMinutes,
    walkKm,
    waitMinutes,
    closedVisits,
    overtimeMinutes: count > 0 ? Math.max(0, clock - day.endMinute) : 0,
  };
}
