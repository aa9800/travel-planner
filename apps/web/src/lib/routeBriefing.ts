import type { PlannerStop } from "@travel/shared";
import type { PlannerRouteSegment, TripLocationPoint } from "@/lib/tripsApi";

export type RouteBriefing = {
  stopCount: number;
  /** The selected day's travel, from its route segments (or the stops when there are none). */
  travel: { distanceKm: number; minutes: number } | null;
  /** Longest leg by travel time; only when there are at least two legs to compare. */
  longestLeg: { label: string; distanceKm: number; minutes: number } | null;
  start: { name: string; carriedOver: boolean } | null;
};

type RouteBriefingInput = {
  stops: PlannerStop[];
  routeSegments: PlannerRouteSegment[];
  startPoint: TripLocationPoint | null;
  carriedOver: boolean;
};

const toNumber = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Facts about one day's route, computed only from data the planner already has. */
export function buildRouteBriefing({
  stops,
  routeSegments,
  startPoint,
  carriedOver,
}: RouteBriefingInput): RouteBriefing {
  const legs = routeSegments.length > 0
    ? routeSegments.map((segment) => ({
        distanceKm: toNumber(segment.distanceKm),
        minutes: toNumber(segment.travelMinutes),
      }))
    : stops.map((stop) => ({
        distanceKm: toNumber(stop.distanceKm),
        minutes: toNumber(stop.travelMinutes),
      }));
  const distanceKm = legs.reduce((sum, leg) => sum + leg.distanceKm, 0);
  const minutes = legs.reduce((sum, leg) => sum + leg.minutes, 0);

  let longestLeg: RouteBriefing["longestLeg"] = null;
  if (routeSegments.length >= 2) {
    const longest = routeSegments.reduce((best, segment) =>
      toNumber(segment.travelMinutes) > toNumber(best.travelMinutes) ? segment : best,
    );
    if (toNumber(longest.travelMinutes) > 0 && longest.label) {
      longestLeg = {
        label: longest.label,
        distanceKm: toNumber(longest.distanceKm),
        minutes: toNumber(longest.travelMinutes),
      };
    }
  }

  return {
    stopCount: stops.length,
    travel: distanceKm > 0 || minutes > 0 ? { distanceKm, minutes } : null,
    longestLeg,
    start: startPoint?.name ? { name: startPoint.name, carriedOver } : null,
  };
}
