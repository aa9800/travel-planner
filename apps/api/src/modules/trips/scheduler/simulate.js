// Timeline simulation of one day: arrival, departure, travel and walking for an ordered stop list.
import { MAX_WAIT_FOR_OPENING_MINUTES } from "./constants.js";
import { earliestVisitStart } from "./openingHours.js";

// order: place indices; anchor: matrix index the day starts from, or -1 (start at the first stop).
// Visits wait for opening time when early; a visit that cannot fit opening hours is marked closed.
export function simulateDay(model, dayIndex, order, anchor) {
  const day = model.days[dayIndex];
  const { places, minutes, km, walkKm: walkTable } = model;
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
    const { start, closed } = earliestVisitStart(
      intervals,
      reached,
      place.stay,
      MAX_WAIT_FOR_OPENING_MINUTES,
    );
    const wait = start - reached;
    visits[position] = {
      placeIndex: order[position],
      arrive: start,
      depart: start + place.stay,
      travelMinutes: legMinutes,
      km: legKm,
      walkKm: legWalkKm,
      wait,
      closed,
    };
    travelMinutes += legMinutes;
    walkKm += legWalkKm;
    waitMinutes += wait;
    if (closed) closedVisits += 1;
    clock = start + place.stay;
    previous = target;
  }

  let returnLeg = null;
  if (model.startMatrixIndex >= 0 && count > 0) {
    const legMinutes = minutes[previous][model.startMatrixIndex];
    const legKm = km[previous][model.startMatrixIndex];
    const legWalkKm = walkTable ? walkTable[previous][model.startMatrixIndex] : 0;
    returnLeg = { travelMinutes: legMinutes, km: legKm, walkKm: legWalkKm };
    travelMinutes += legMinutes;
    walkKm += legWalkKm;
  }

  const finish = count > 0 ? clock : day.startMinute;
  return {
    dayIndex,
    visits,
    returnLeg,
    travelMinutes,
    walkKm,
    waitMinutes,
    closedVisits,
    overtimeMinutes: Math.max(0, finish - day.endMinute),
  };
}
