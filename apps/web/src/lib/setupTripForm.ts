import type { PlannerTripConfig, TripPayload } from "./tripsApi";

export type TripFormState = Pick<
  PlannerTripConfig,
  "title" | "startDate" | "days" | "lunchTime" | "dinnerTime" | "travelRegion" | "startPoint"
> & {
  transportType: string;
};

export function createSetupTripForm(
  defaultTitle: string,
  trip?: PlannerTripConfig,
  transportType = "walk",
): TripFormState {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return {
    title: trip?.title ?? defaultTitle,
    startDate: trip?.startDate ?? `${today.getFullYear()}-${month}-${day}`,
    days: trip?.days ?? 1,
    lunchTime: trip?.lunchTime ?? "12:00",
    dinnerTime: trip?.dinnerTime ?? "18:30",
    transportType,
    travelRegion: trip?.travelRegion ?? "korea",
    startPoint: trip?.startPoint ?? null,
  };
}

// The API keeps this many characters.
const cutDestination = (name?: string) => (name ?? "").trim().slice(0, 100).trim();

/** The destination the setup page fills in: the start point's name, else the first stop's. */
export function deriveTripDestination(
  startPoint: { name?: string } | null,
  stops: readonly { name: string }[],
) {
  return cutDestination(startPoint?.name) || cutDestination(stops[0]?.name);
}

/** A loaded trip's own destination (a city, say), or null when it was only derived and may follow edits. */
export function getOwnDestination(trip: PlannerTripConfig, stops: readonly { name: string }[]) {
  const destination = trip.destination.trim();
  // Optimizing reorders the stops, so the name may have come from any of them.
  const derived = [trip.startPoint, ...stops].some((place) => cutDestination(place?.name) === destination);
  return destination && !derived ? destination : null;
}

export function buildSetupTripPayload(form: TripFormState, destination: string): TripPayload {
  return {
    title: form.title.trim(),
    destination,
    startDate: form.startDate,
    days: form.days,
    lunchTime: form.lunchTime,
    dinnerTime: form.dinnerTime,
    tags: [],
    travelRegion: form.travelRegion,
    startPoint: form.startPoint,
    endPoint: null,
  };
}
