import { getDbPool } from "../../database/mysql.js";
import { toDateOnly } from "../../lib/dateOnly.js";
import { loadPlaceProfiles } from "../places/placeProfile.js";
import { getTravelMatrix } from "../routing/travelMatrix.js";
import { scheduleTrip } from "./scheduler/index.js";
import { loadTripOptimization, saveTripOptimization } from "./tripOptimizationStore.js";
import {
  DEFAULT_DAY_END_MINUTE,
  DEFAULT_DAY_START_MINUTE,
  getDominantTransportType,
  isFixedDayStop,
  parseTimeToMinutes,
  splitDayStopsForRouting,
  toRouteAnchor,
} from "./tripRouteInputs.js";
import { buildRouteSegments } from "./tripRouteSegments.js";

export function toMatrixMode(transportType = "walk") {
  if (transportType === "walk") return "walk";
  if (transportType === "car" || transportType === "taxi") return "car";
  return "transit";
}

export function toSchedulerDay(dateValue, startMinute, endMinute) {
  const date = toDateOnly(dateValue);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (!Number.isInteger(weekday)) {
    throw new TypeError("trip_days.date is required for itinerary scheduling");
  }
  return { date, weekday: (weekday + 6) % 7, startMinute, endMinute };
}

async function buildRealisticPlan(connection, { dayRows, stopRows, theme, startPoint, travelRegion }) {
  const startMinute = parseTimeToMinutes(theme.startTime, DEFAULT_DAY_START_MINUTE);
  const endMinute = parseTimeToMinutes(theme.endTime, DEFAULT_DAY_END_MINUTE);
  const days = dayRows.map((day) => toSchedulerDay(day.date, startMinute, endMinute));
  const dayIndexById = new Map(dayRows.map((day, index) => [String(day.id), index]));
  const { validStops, invalidStops } = splitDayStopsForRouting(stopRows);
  const profiles = await loadPlaceProfiles(connection, validStops.map((stop) => stop.place_id));
  const stops = validStops.map((stop) => {
    const profile = profiles.get(String(stop.place_id)) ?? null;
    return {
      id: String(stop.id),
      name: stop.name,
      lat: stop.lat,
      lng: stop.lng,
      categoryKey: profile?.categoryKey ?? stop.category_key,
      profile,
      stayMinutes: Number(stop.stay_minutes) || profile?.typicalStayMinutes || 60,
      fixedDay: isFixedDayStop(stop) ? dayIndexById.get(String(stop.trip_day_id)) + 1 : undefined,
    };
  });
  const transportType = getDominantTransportType(validStops);
  const mode = toMatrixMode(transportType);
  const points = stops.map(({ id, lat, lng }) => ({ id, lat, lng }));
  if (startPoint) points.unshift({ id: "start", lat: startPoint.lat, lng: startPoint.lng });

  const ids = points.map(({ id }) => id);
  // Reuse the checked-out connection for cache queries. Estimate mode skips those queries too.
  const matrix = await getTravelMatrix(points, mode, {
    db: connection,
    estimateOnly: process.env.TRIPFLOW_MATRIX === "estimate",
  });
  const scheduled = scheduleTrip({
    days,
    startPoint,
    mode,
    stops,
    matrix: { ids, ...matrix },
    prefs: {
      lunchMinute: parseTimeToMinutes(theme.lunchTime, 12 * 60),
      dinnerMinute: parseTimeToMinutes(theme.dinnerTime, 18 * 60 + 30),
    },
  });

  const stopsById = new Map(validStops.map((stop) => [String(stop.id), stop]));
  const matrixIndexById = new Map(ids.map((id, index) => [id, index]));
  const unscheduledIds = new Set([...scheduled.unscheduled, ...invalidStops.map((stop) => String(stop.id))]);
  const unscheduledNamesById = new Map();
  const result = dayRows.map((dayRow) => ({ dayRow, unroutedStops: [] }));
  for (const stop of stopRows) {
    if (unscheduledIds.has(String(stop.id))) {
      result[dayIndexById.get(String(stop.trip_day_id))].unroutedStops.push(stop);
      unscheduledNamesById.set(String(stop.id), stop.name);
    }
  }

  let dayStartAnchor = startPoint;
  let previousIndex = matrixIndexById.get("start");
  const segmentCache = new Map();
  for (const [dayIndex, day] of result.entries()) {
    day.visits = scheduled.days[dayIndex].stops.map((visit) => {
      const currentIndex = matrixIndexById.get(visit.id);
      const walkKm = matrix.walkKm[previousIndex]?.[currentIndex];
      previousIndex = currentIndex;
      return {
        ...visit,
        stop: stopsById.get(visit.id),
        mode: walkKm === visit.kmFromPrev ? "walk" : transportType,
      };
    });
    const orderedNodes = day.visits.map(({ stop }) => stop);
    day.routeSegments = await buildRouteSegments({
      orderedNodes,
      startAnchor: dayStartAnchor,
      transportType,
      travelRegion,
      segmentCache,
      incomingLegs: day.visits,
    });
    dayStartAnchor = toRouteAnchor(orderedNodes.at(-1)) ?? dayStartAnchor;
  }

  const extraWarnings = scheduled.notes.map(({ kind, ...note }) => ({
    ...note,
    kind: "briefing",
    noteKind: kind,
  }));
  if (unscheduledIds.size > 0) {
    extraWarnings.push({
      kind: "unscheduled",
      stopIds: [...unscheduledIds],
      stopNames: [...unscheduledIds].map((id) => unscheduledNamesById.get(id)),
      message: "방문 시간을 배정하지 못한 장소를 원래 일차 끝에 보관했습니다.",
    });
  }
  return { days: result, extraWarnings };
}

async function optimizeWithPlan(userId, tripId, buildPlan) {
  const connection = await getDbPool().getConnection();

  try {
    const input = await loadTripOptimization(connection, userId, tripId);
    if (!input) return false;

    const plan = await buildPlan(connection, input);
    await saveTripOptimization(connection, userId, tripId, plan);
    return true;
  } finally {
    connection.release();
  }
}

export async function runTripOptimization(userId, tripId, options, buildLegacyPlan) {
  const tripIdNumber = Number(tripId);
  const manualOrderByDay = options?.manualOrderByDay ?? {};
  if (process.env.TRIPFLOW_OPTIMIZER !== "legacy" && Object.keys(manualOrderByDay).length === 0) {
    try {
      return await optimizeWithPlan(userId, tripIdNumber, buildRealisticPlan);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[trip-optimizer] Falling back to legacy for trip ${tripIdNumber}: ${message.replace(/\s+/g, " ")}`,
      );
    }
  }

  return optimizeWithPlan(userId, tripIdNumber, (_connection, input) =>
    buildLegacyPlan(input, manualOrderByDay),
  );
}
