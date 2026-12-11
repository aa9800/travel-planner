// Objective weights and scheduling defaults. Lower total cost is better.
// Units: per minute, per km or per occurrence as named.

export const W_TRAVEL_PER_MINUTE = 1;
// A visit that cannot start and finish inside opening hours. Effectively forbidden.
export const W_CLOSED_VISIT = 100000;
// Active lunch/dinner slot with no place suited to that meal near the slot time.
export const W_MEAL_MISS = 90;
// Per minute the matched meal place arrival is away from the preferred meal minute.
export const W_MEAL_DEVIATION_PER_MINUTE = 0.8;
// A meal stop visited when it does not serve as lunch or dinner.
export const W_MEAL_OFF_TIME = 750;
// Two restaurants back to back on the same day.
export const W_CONSECUTIVE_MEAL = 150;
// Another meal stop starts less than four hours after lunch starts.
export const W_MEAL_TOO_SOON = 250;
// Cafe/dessert directly after a meal place.
export const W_CAFE_AFTER_MEAL = 40;
// Per minute a cafe/dessert stop is away from the mid-afternoon target.
export const W_CAFE_DEVIATION_PER_MINUTE = 0.2;
// Per km walked above prefs.maxWalkKmPerDay on a day.
export const W_WALK_OVER_PER_KM = 400;
// Per minute the last departure is past day.endMinute, up to OVERTIME_SOFT_LIMIT_MINUTES.
export const W_OVERTIME_PER_MINUTE = 20;
// Per minute past day.endMinute beyond OVERTIME_SOFT_LIMIT_MINUTES.
export const W_OVERTIME_EXCESS_PER_MINUTE = 500;
// Per minute spent waiting for opening or the start of a meal window.
export const W_WAIT_PER_MINUTE = 1.5;
// Rate for the part of the first wait that exceeds FIRST_WAIT_GRACE_MINUTES.
export const W_FIRST_WAIT_EXCESS_PER_MINUTE = 5;
// Per bar visit before BAR_EVENING_START_MINUTE.
export const W_BAR_BEFORE_EVENING = 400;
// Per squared difference from the mean stop count. Moving one stop from a 7-stop day
// to a 3-stop day saves 270 points, enough to outweigh a meal miss or a modest detour.
export const W_DAY_IMBALANCE = 45;
// Per stop left out of the schedule.
export const W_UNSCHEDULED = 2500;

export const OVERTIME_SOFT_LIMIT_MINUTES = 30;
export const FIRST_WAIT_GRACE_MINUTES = 30;
export const MIN_MINUTES_AFTER_LUNCH = 240;
// Tolerance for floating-point noise when adding fractional walking distances.
export const WALK_LIMIT_EPSILON_KM = 1e-9;
// Default meal windows and the radius used for preferences outside them.
export const LUNCH_WINDOW = Object.freeze({ start: 11 * 60 + 30, end: 13 * 60 + 30 });
export const DINNER_WINDOW = Object.freeze({ start: 17 * 60 + 30, end: 19 * 60 + 30 });
export const CUSTOM_MEAL_WINDOW_MINUTES = 75;
// Minimum minutes a meal slot must overlap the day window to be active.
export const MEAL_SLOT_MIN_OVERLAP_MINUTES = 45;
// Breakfast-fit places visited before this minute are not "off-time".
export const BREAKFAST_LATEST_MINUTE = 630;

// Known-hours places: arriving at most this many minutes before opening means waiting to enter;
// earlier arrival is treated as a closed visit (matches the evaluation replay rule).
export const MAX_WAIT_FOR_OPENING_MINUTES = 60;
export const MAX_WAIT_FOR_MEAL_MINUTES = 90;
export const MEAL_WAIT_WINDOW_LEAD_MINUTES = 30;
export const BAR_EVENING_START_MINUTE = 17 * 60;

export const DEFAULT_STAY_MINUTES = 60;
export const DEFAULT_PREFS = Object.freeze({
  lunchMinute: 720,
  dinnerMinute: 1110,
  seed: 1,
});
export const DEFAULT_MAX_WALK_KM = Object.freeze({ walk: 8, transit: 5, car: 5 });

// Search budget (iteration counts, never wall-clock, so results stay deterministic).
export const ANNEAL_ITERATIONS_PER_STOP = 600;
export const ANNEAL_MAX_ITERATIONS = 30000;
export const ANNEAL_START_TEMPERATURE = 60;
export const ANNEAL_END_TEMPERATURE = 0.5;
export const DESCENT_MAX_PASSES = 30;
