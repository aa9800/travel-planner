import type { SetupPlannerStop } from "./setupStopForm.ts";
import type { TripFormState } from "./setupTripForm.ts";

const STORAGE_KEY = "tripflow.setupDraft";

export type SetupDraft = { tripForm: TripFormState; stops: SetupPlannerStop[] };

/** A new trip that is not saved yet, kept for this tab so signing in or leaving does not lose it. */
export function readSetupDraft(): SetupDraft | null {
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return draft?.tripForm && Array.isArray(draft.stops) ? draft : null;
  } catch {
    return null;
  }
}

/** An untouched form (still equal to `defaults`) is not a draft. */
export function writeSetupDraft(draft: SetupDraft, defaults: TripFormState) {
  try {
    if (draft.stops.length === 0 && JSON.stringify(draft.tripForm) === JSON.stringify(defaults)) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Storage unavailable: the form still works, it is just not kept.
  }
}

export function clearSetupDraft() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}
