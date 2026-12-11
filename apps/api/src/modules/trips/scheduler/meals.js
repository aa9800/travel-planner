// Meal slots per day and matching of meal places to those slots.
import {
  MAX_WAIT_FOR_MEAL_MINUTES,
  MEAL_SLOT_MIN_OVERLAP_MINUTES,
  MEAL_WAIT_WINDOW_LEAD_MINUTES,
  MEAL_WINDOW_MINUTES,
} from "./constants.js";
import { earliestVisitStart } from "./openingHours.js";

// Match the scorecard's meal fit: an explicit tag, or a restaurant with no tags.
export function mealFitFor(mealFit, categoryKey, meal) {
  return mealFit?.length > 0 ? mealFit.includes(meal) : categoryKey === "restaurant";
}

function eligibleWindowStart(reached, stay, intervals, endMinute, mealMinute) {
  if (mealMinute === null) return Infinity;
  const start = mealMinute - MEAL_WAIT_WINDOW_LEAD_MINUTES;
  const wait = start - reached;
  if (wait <= 0 || wait > MAX_WAIT_FOR_MEAL_MINUTES || start + stay > endMinute) return Infinity;
  return earliestVisitStart(intervals, start, stay, 0).closed ? Infinity : start;
}

// Use the raw arrival after travel and the visit day's opening intervals (null if unknown).
// Pass null for a meal the place does not fit.
// Return the earliest eligible window start, or null to use the ordinary opening rule.
export function mealWaitStart(reached, stay, intervals, endMinute, lunchMinute, dinnerMinute) {
  const start = Math.min(
    eligibleWindowStart(reached, stay, intervals, endMinute, lunchMinute),
    eligibleWindowStart(reached, stay, intervals, endMinute, dinnerMinute),
  );
  return start === Infinity ? null : start;
}

function slotIsActive(minute, day) {
  const overlap =
    Math.min(minute + MEAL_WINDOW_MINUTES, day.endMinute) -
    Math.max(minute - MEAL_WINDOW_MINUTES, day.startMinute);
  return overlap >= MEAL_SLOT_MIN_OVERLAP_MINUTES;
}

// Per day: { lunch: minute|null, dinner: minute|null, cafe: minute } where null = no slot that day.
export function buildMealSlots(model) {
  const { lunchMinute, dinnerMinute } = model.prefs;
  return model.days.map((day) => {
    const lunch = slotIsActive(lunchMinute, day) ? lunchMinute : null;
    const dinner = slotIsActive(dinnerMinute, day) ? dinnerMinute : null;
    let cafe;
    if (lunch !== null && dinner !== null) cafe = Math.round((lunch + dinner) / 2);
    else if (lunch !== null) cafe = lunch + 150;
    else cafe = Math.round((day.startMinute + day.endMinute) / 2);
    return { lunch, dinner, cafe };
  });
}

function pickClosest(sim, places, target, fits, taken) {
  let best = -1;
  let bestGap = Infinity;
  for (let position = 0; position < sim.visits.length; position += 1) {
    if (position === taken) continue;
    const visit = sim.visits[position];
    if (visit.closed || !fits(places[visit.placeIndex])) continue;
    const gap = Math.abs(visit.arrive - target);
    if (gap <= MEAL_WINDOW_MINUTES && gap < bestGap) {
      best = position;
      bestGap = gap;
    }
  }
  return best;
}

// Returns visit positions serving lunch/dinner (-1 when none) for a simulated day.
export function assignMeals(model, sim, slots) {
  const { places } = model;
  const fitsLunch = (place) => place.fitsLunch;
  const fitsDinner = (place) => place.fitsDinner;
  const lunch = slots.lunch === null ? -1 : pickClosest(sim, places, slots.lunch, fitsLunch, -1);
  const dinner =
    slots.dinner === null ? -1 : pickClosest(sim, places, slots.dinner, fitsDinner, -1);
  if (lunch !== dinner || lunch < 0) return { lunch, dinner };

  // When meal windows overlap, a stop can serve at most one of them. Prefer serving both.
  const otherLunch = pickClosest(sim, places, slots.lunch, fitsLunch, lunch);
  const otherDinner = pickClosest(sim, places, slots.dinner, fitsDinner, dinner);
  const gap = (position, target) =>
    position < 0 ? Infinity : Math.abs(sim.visits[position].arrive - target);
  const lunchGap = gap(lunch, slots.lunch);
  const dinnerGap = gap(dinner, slots.dinner);
  const costKeepingLunch = lunchGap + gap(otherDinner, slots.dinner);
  const costKeepingDinner = dinnerGap + gap(otherLunch, slots.lunch);
  if (
    costKeepingDinner < costKeepingLunch ||
    (costKeepingDinner === costKeepingLunch && dinnerGap < lunchGap)
  ) {
    return { lunch: otherLunch, dinner };
  }
  return { lunch, dinner: otherDinner };
}
