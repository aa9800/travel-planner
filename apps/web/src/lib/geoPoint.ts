/** Whether a point can go on a map. Places saved by name only come back as (0, 0). */
export function hasPoint<T extends { lat?: number | null; lng?: number | null }>(
  point: T | null | undefined,
): point is T & { lat: number; lng: number } {
  return Boolean(
    point &&
      typeof point.lat === "number" &&
      typeof point.lng === "number" &&
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      !(point.lat === 0 && point.lng === 0),
  );
}

/** Each stop's number as its day's list shows it: 1, 2, 3 per day, counting stops without a point. */
export function numberStopsByDay(stops: readonly { id: string; dayNumber?: number }[]) {
  const counts = new Map<number, number>();
  return new Map(
    stops.map((stop) => {
      const day = stop.dayNumber ?? 1;
      const order = (counts.get(day) ?? 0) + 1;
      counts.set(day, order);
      return [stop.id, order];
    }),
  );
}
