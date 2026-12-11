import type { PlannerStop } from "@travel/shared";
import { getStopDisplayDay, isStopDayFixed } from "./stopDaySelection.ts";

type SetupDayStop = Pick<PlannerStop, "categoryKey" | "dayNumber" | "dayLocked" | "stopOrder">;

export function getSetupDayGroups<Stop extends SetupDayStop>(stops: readonly Stop[], days: number) {
  const groups = new Map<number | undefined, { day: number | undefined; stops: Stop[]; fixedCount: number }>();

  for (let day = 1; day <= days; day += 1) {
    groups.set(day, { day, stops: [], fixedCount: 0 });
  }

  for (const stop of stops) {
    const day = getStopDisplayDay(stop, days);
    const group = groups.get(day) ?? { day, stops: [], fixedCount: 0 };
    group.stops.push(stop);
    if (isStopDayFixed(stop)) group.fixedCount += 1;
    groups.set(day, group);
  }

  return [...groups.values()]
    .sort((a, b) => (a.day ?? Infinity) - (b.day ?? Infinity))
    .map((group) => {
      group.stops.sort((a, b) => (a.stopOrder ?? 1) - (b.stopOrder ?? 1));
      return group;
    });
}

export function isSetupDayOpen(stopCount: number, expanded?: boolean) {
  return expanded ?? stopCount > 0;
}
