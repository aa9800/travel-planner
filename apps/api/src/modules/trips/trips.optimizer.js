import { getDbPool } from "../../database/mysql.js";
import { env } from "../../config/env.js";

const MAP_POSITIONS = [
  { x: 18, y: 52 },
  { x: 56, y: 32 },
  { x: 50, y: 56 },
  { x: 63, y: 76 },
  { x: 30, y: 28 },
  { x: 72, y: 46 },
  { x: 42, y: 72 },
];

const WALK_CLUSTER_MAX_DISTANCE_KM = 0.7;
const WALK_CLUSTER_MAX_STOPS = 4;
const CAR_PARKING_PENALTY_MINUTES = 10;
const KAKAO_DIRECTIONS_API_URL = "https://apis-navi.kakaomobility.com/v1/directions";
const GOOGLE_ROUTES_API_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";

function createId() {
  const suffix = Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0");

  return Number(`${Date.now()}${suffix}`);
}

function parseJsonValue(value, fallback) {
  if (!value) {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function hasValidCoordinates(point) {
  if (!point || typeof point !== "object") {
    return false;
  }

  const lat = Number(point.lat);
  const lng = Number(point.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return false;
  }

  return !(lat === 0 && lng === 0);
}

function normalizeLocationPoint(value) {
  if (!hasValidCoordinates(value)) {
    return null;
  }

  return {
    name: typeof value.name === "string" ? value.name : "지점",
    address: typeof value.address === "string" ? value.address : "",
    lat: Number(value.lat),
    lng: Number(value.lng),
  };
}

function parseTimeToMinutes(value) {
  const [hours, minutes] = String(value).slice(0, 5).split(":").map(Number);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return 10 * 60;
  }

  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes) {
  const normalized = Math.max(0, Math.round(totalMinutes));
  const hours = String(Math.floor(normalized / 60) % 24).padStart(2, "0");
  const minutes = String(normalized % 60).padStart(2, "0");

  return `${hours}:${minutes}:00`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value, precision = 2) {
  return Number(value.toFixed(precision));
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

export function haversineDistanceKm(from, to) {
  const lat1Deg = Number(from?.lat);
  const lng1Deg = Number(from?.lng);
  const lat2Deg = Number(to?.lat);
  const lng2Deg = Number(to?.lng);

  if (
    !Number.isFinite(lat1Deg) ||
    !Number.isFinite(lng1Deg) ||
    !Number.isFinite(lat2Deg) ||
    !Number.isFinite(lng2Deg)
  ) {
    return 0;
  }

  if (lat1Deg === lat2Deg && lng1Deg === lng2Deg) {
    return 0;
  }

  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2Deg - lat1Deg);
  const dLng = toRadians(lng2Deg - lng1Deg);
  const lat1 = toRadians(lat1Deg);
  const lat2 = toRadians(lat2Deg);

  const rawA =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  const a = clamp(rawA, 0, 1);

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function mergeRoutePaths(paths) {
  const merged = [];

  for (const path of paths) {
    if (!Array.isArray(path) || path.length === 0) {
      continue;
    }

    if (merged.length === 0) {
      merged.push(...path);
      continue;
    }

    const [firstPoint] = path;
    const lastMergedPoint = merged[merged.length - 1];
    const isDuplicate =
      lastMergedPoint &&
      firstPoint &&
      Math.abs(lastMergedPoint.lat - firstPoint.lat) < 0.000001 &&
      Math.abs(lastMergedPoint.lng - firstPoint.lng) < 0.000001;

    if (isDuplicate) {
      merged.push(...path.slice(1));
    } else {
      merged.push(...path);
    }
  }

  return merged;
}

function decodeEncodedPolyline(encoded) {
  if (!encoded) {
    return [];
  }

  const coordinates = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte = null;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    result = 0;
    shift = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    coordinates.push({
      lat: lat / 1e5,
      lng: lng / 1e5,
    });
  }

  return coordinates;
}

function toKakaoCoordinate(value, name = "") {
  const x = Number(value?.lng);
  const y = Number(value?.lat);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return "";
  }

  if (name) {
    return `${x},${y},name=${encodeURIComponent(name)}`;
  }

  return `${x},${y}`;
}

function extractKakaoRoutePath(route) {
  const roadPaths =
    route?.sections?.flatMap((section) =>
      Array.isArray(section?.roads)
        ? section.roads.map((road) => {
            if (!Array.isArray(road?.vertexes) || road.vertexes.length < 2) {
              return [];
            }

            const points = [];

            for (let index = 0; index < road.vertexes.length - 1; index += 2) {
              const lng = Number(road.vertexes[index]);
              const lat = Number(road.vertexes[index + 1]);

              if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                continue;
              }

              points.push({ lat, lng });
            }

            return points;
          })
        : [],
    ) ?? [];

  return mergeRoutePaths(roadPaths);
}

function buildKakaoDirectionsUrl(from, to) {
  const params = new URLSearchParams({
    origin: toKakaoCoordinate(from, from.name),
    destination: toKakaoCoordinate(to, to.name),
    priority: "RECOMMEND",
    alternatives: "false",
    road_details: "false",
    summary: "false",
  });

  return `${KAKAO_DIRECTIONS_API_URL}?${params.toString()}`;
}

function buildGoogleRoutesRequestBody(from, to) {
  return {
    origin: {
      location: {
        latLng: {
          latitude: Number(from.lat),
          longitude: Number(from.lng),
        },
      },
    },
    destination: {
      location: {
        latLng: {
          latitude: Number(to.lat),
          longitude: Number(to.lng),
        },
      },
    },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_AWARE",
    computeAlternativeRoutes: false,
    polylineQuality: "HIGH_QUALITY",
    languageCode: "ko-KR",
    units: "METRIC",
  };
}

function parseDurationSeconds(durationValue) {
  if (typeof durationValue !== "string") {
    return 0;
  }

  const seconds = Number(String(durationValue).replace("s", ""));
  return Number.isFinite(seconds) ? seconds : 0;
}

function extractGoogleRoutePath(route) {
  const routePolyline = decodeEncodedPolyline(route?.polyline?.encodedPolyline);

  if (routePolyline.length > 1) {
    return routePolyline;
  }

  const stepPolylines =
    route?.legs?.flatMap((leg) =>
      Array.isArray(leg.steps)
        ? leg.steps.map((step) => decodeEncodedPolyline(step?.polyline?.encodedPolyline))
        : [],
    ) ?? [];

  return mergeRoutePaths(stepPolylines);
}

function getFallbackPath(from, to) {
  return [
    { lat: Number(from.lat), lng: Number(from.lng) },
    { lat: Number(to.lat), lng: Number(to.lng) },
  ];
}

function buildWalkLeg(from, to) {
  const distanceKm = haversineDistanceKm(from, to);

  if (distanceKm < 0.02) {
    return {
      distanceKm: 0,
      minutes: 0,
      rawMinutes: 0,
      kind: "walk",
    };
  }

  const rawMinutes = distanceKm * 14 + (distanceKm > 1 ? (distanceKm - 1) * 1.5 : 0);
  const minutes = Math.max(3, Math.round(rawMinutes));

  return {
    distanceKm: roundTo(distanceKm, 2),
    minutes,
    rawMinutes,
    kind: "walk",
  };
}

function buildTransitLeg(from, to, transportType) {
  const distanceKm = haversineDistanceKm(from, to);

  if (distanceKm < 0.02) {
    return {
      distanceKm: 0,
      minutes: 0,
      rawMinutes: 0,
      kind: transportType,
    };
  }

  const walkLeg = buildWalkLeg(from, to);

  if (transportType === "walk") {
    return walkLeg;
  }

  if (transportType === "taxi") {
    const rawMinutes =
      3 + (distanceKm <= 10 ? distanceKm * 2.4 : 24 + (distanceKm - 10) * 1.4);

    return {
      distanceKm: roundTo(distanceKm, 2),
      minutes: Math.max(4, Math.round(rawMinutes)),
      rawMinutes,
      kind: "taxi",
    };
  }

  const fixedPenalty = transportType === "subway" ? 7 : 8;
  const speedFactor = transportType === "subway" ? 2.3 : 3.8;
  const rawTransitMinutes = fixedPenalty + distanceKm * speedFactor;
  const transitMinutes = Math.max(5, Math.round(rawTransitMinutes));

  if (distanceKm <= 0.8 && walkLeg.minutes <= transitMinutes + 2) {
    return walkLeg;
  }

  return {
    distanceKm: roundTo(distanceKm, 2),
    minutes: transitMinutes,
    rawMinutes: rawTransitMinutes,
    kind: transportType,
  };
}

function buildCarLeg(from, to, options = {}) {
  const { internalWalk = false, forceCar = false, skipParkingPenalty = false } = options;
  const distanceKm = haversineDistanceKm(from, to);

  if (distanceKm < 0.02) {
    return {
      distanceKm: 0,
      minutes: 0,
      rawMinutes: 0,
      kind: internalWalk ? "walk" : "car",
    };
  }

  if (internalWalk || (distanceKm <= 0.45 && !forceCar)) {
    return buildWalkLeg(from, to);
  }

  const driveRawMinutes =
    4 + (distanceKm <= 10 ? distanceKm * 2.4 : 24 + (distanceKm - 10) * 1.3);
  const parkingPenalty = skipParkingPenalty ? 0 : CAR_PARKING_PENALTY_MINUTES;

  return {
    distanceKm: roundTo(distanceKm, 2),
    minutes: Math.max(4, Math.round(driveRawMinutes)) + parkingPenalty,
    rawMinutes: driveRawMinutes + parkingPenalty,
    kind: "car",
  };
}

export function getTravelLeg(from, to, transportType, options = {}) {
  if (!from || !to) {
    return { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType };
  }

  if (transportType === "car") {
    return buildCarLeg(from, to, options);
  }

  return buildTransitLeg(from, to, transportType);
}

async function fetchRouteSegment(from, to, kind, travelRegion = "korea") {
  const fallbackLeg =
    kind === "car" ? buildCarLeg(from, to) : getTravelLeg(from, to, kind === "transit" ? "subway" : kind);

  if (kind !== "car" && kind !== "taxi") {
    return {
      ...fallbackLeg,
      path: getFallbackPath(from, to),
      mode: kind,
      source: "heuristic",
    };
  }

  const routeProvider = travelRegion === "korea" ? "kakao" : "google";

  if (routeProvider === "kakao" && !env.kakao.restApiKey) {
    return {
      ...fallbackLeg,
      path: getFallbackPath(from, to),
      mode: kind,
      source: "heuristic",
    };
  }

  if (routeProvider === "google" && !env.googleMaps.serverApiKey) {
    return {
      ...fallbackLeg,
      path: getFallbackPath(from, to),
      mode: kind,
      source: "heuristic",
    };
  }

  try {
    if (routeProvider === "google") {
      const response = await fetch(GOOGLE_ROUTES_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": env.googleMaps.serverApiKey,
          "X-Goog-FieldMask":
            "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.polyline.encodedPolyline",
        },
        body: JSON.stringify(buildGoogleRoutesRequestBody(from, to)),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        console.error("[routes] request failed", {
          provider: "google-routes",
          kind,
          status: response.status,
          from: { lat: from.lat, lng: from.lng },
          to: { lat: to.lat, lng: to.lng },
          body: errorBody.slice(0, 400),
        });
        throw new Error(`Google routes request failed with status ${response.status}`);
      }

      const data = await response.json();
      const route = data.routes?.[0];

      if (!route) {
        console.error("[routes] no route returned", {
          provider: "google-routes",
          kind,
          from: { lat: from.lat, lng: from.lng },
          to: { lat: to.lat, lng: to.lng },
          data,
        });
        throw new Error("Google routes returned no route");
      }

      const path = extractGoogleRoutePath(route);
      const distanceMeters = Number(route.distanceMeters ?? 0);
      const durationSeconds = parseDurationSeconds(route.duration);

      return {
        distanceKm: roundTo(distanceMeters / 1000, 2),
        minutes: Math.max(1, Math.round(durationSeconds / 60)),
        path: path.length > 1 ? path : getFallbackPath(from, to),
        mode: kind,
        source: "google-routes",
      };
    }

    const response = await fetch(buildKakaoDirectionsUrl(from, to), {
      method: "GET",
      headers: {
        Authorization: `KakaoAK ${env.kakao.restApiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      console.error("[routes] request failed", {
        provider: "kakao-navi",
        kind,
        status: response.status,
        from: { lat: from.lat, lng: from.lng },
        to: { lat: to.lat, lng: to.lng },
        body: errorBody.slice(0, 400),
      });
      throw new Error(`Kakao directions request failed with status ${response.status}`);
    }

    const data = await response.json();
    const route = data.routes?.[0];

    if (!route || Number(route.result_code) !== 0) {
      console.error("[routes] no route returned", {
        provider: "kakao-navi",
        kind,
        from: { lat: from.lat, lng: from.lng },
        to: { lat: to.lat, lng: to.lng },
        data,
      });
      throw new Error(route?.result_msg || "Kakao directions returned no route");
    }

    const path = extractKakaoRoutePath(route);
    const distanceMeters = Number(route.summary?.distance ?? 0);
    const durationSeconds = Number(route.summary?.duration ?? 0);

    if (path.length <= 1) {
      console.warn("[routes] polyline missing, fallback to straight path", {
        provider: "kakao-navi",
        kind,
        from: { lat: from.lat, lng: from.lng },
        to: { lat: to.lat, lng: to.lng },
        distanceMeters,
        durationSeconds,
      });
    } else {
      console.info("[routes] route ok", {
        provider: "kakao-navi",
        kind,
        points: path.length,
        distanceMeters,
        durationSeconds,
      });
    }

    return {
      distanceKm: roundTo(distanceMeters / 1000, 2),
      minutes: Math.max(1, Math.round(durationSeconds / 60)),
      path: path.length > 1 ? path : getFallbackPath(from, to),
      mode: kind,
      source: "kakao-navi",
    };
  } catch (error) {
    console.warn("[routes] fallback leg used", {
      provider: routeProvider === "kakao" ? "kakao-navi" : "google-routes",
      kind,
      from: { lat: from.lat, lng: from.lng },
      to: { lat: to.lat, lng: to.lng },
      message: error instanceof Error ? error.message : "unknown error",
    });
    return {
      ...fallbackLeg,
      path: getFallbackPath(from, to),
      mode: kind,
      source: "heuristic",
    };
  }
}

function getCentroid(nodes) {
  return {
    lat: nodes.reduce((sum, node) => sum + node.lat, 0) / nodes.length,
    lng: nodes.reduce((sum, node) => sum + node.lng, 0) / nodes.length,
  };
}

function getLegCost(from, to, costGetter) {
  const leg = costGetter(from, to);
  const minutes = Number(leg?.rawMinutes ?? leg?.minutes ?? 0);
  const distanceKm = Number(leg?.distanceKm ?? 0);
  return minutes + distanceKm * 1e-4;
}

function scoreRoute(route, anchorStart, anchorEnd, costGetter) {
  if (route.length === 0) {
    return 0;
  }

  let total = 0;

  if (anchorStart) {
    total += getLegCost(anchorStart, route[0], costGetter);
  }

  for (let index = 0; index < route.length - 1; index += 1) {
    total += getLegCost(route[index], route[index + 1], costGetter);
  }

  if (anchorEnd) {
    total += getLegCost(route[route.length - 1], anchorEnd, costGetter);
  }

  return total;
}

function buildNearestNeighborSeed(nodes, startNode, anchorEnd, costGetter) {
  const remaining = nodes.filter((node) => String(node.id) !== String(startNode.id));
  const route = [startNode];

  while (remaining.length > 0) {
    const current = route[route.length - 1];
    let bestIndex = 0;
    let bestCost = Number.POSITIVE_INFINITY;

    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      let cost = getLegCost(current, candidate, costGetter);

      if (anchorEnd && remaining.length > 1) {
        cost -= getLegCost(candidate, anchorEnd, costGetter) * 0.05;
      }

      if (cost < bestCost) {
        bestCost = cost;
        bestIndex = index;
      }
    }

    route.push(remaining[bestIndex]);
    remaining.splice(bestIndex, 1);
  }

  return route;
}

export function twoOptRoute(
  route,
  anchorStart,
  anchorEnd,
  costGetter,
  { fixedStartCount = 0, fixedEndCount = 0 } = {},
) {
  const movableStart = Math.max(0, fixedStartCount);
  const movableEnd = route.length - 1 - Math.max(0, fixedEndCount);

  if (movableEnd - movableStart + 1 < 2) {
    return [...route];
  }

  let bestRoute = [...route];
  let bestScore = scoreRoute(bestRoute, anchorStart, anchorEnd, costGetter);
  let improved = true;

  while (improved) {
    improved = false;

    for (let i = movableStart; i < movableEnd; i += 1) {
      for (let j = i + 1; j <= movableEnd; j += 1) {
        const candidate = [
          ...bestRoute.slice(0, i),
          ...bestRoute.slice(i, j + 1).reverse(),
          ...bestRoute.slice(j + 1),
        ];
        const candidateScore = scoreRoute(candidate, anchorStart, anchorEnd, costGetter);

        if (candidateScore + 1e-6 < bestScore) {
          bestRoute = candidate;
          bestScore = candidateScore;
          improved = true;
        }
      }
    }
  }

  return bestRoute;
}

export function orOptRoute(
  route,
  anchorStart,
  anchorEnd,
  costGetter,
  { fixedStartCount = 0, fixedEndCount = 0 } = {},
) {
  const movableStart = Math.max(0, fixedStartCount);
  const movableEnd = route.length - 1 - Math.max(0, fixedEndCount);

  if (movableEnd - movableStart + 1 < 3) {
    return [...route];
  }

  let bestRoute = [...route];
  let bestScore = scoreRoute(bestRoute, anchorStart, anchorEnd, costGetter);
  let improved = true;

  while (improved) {
    improved = false;

    for (const segLen of [1, 2]) {
      for (let i = movableStart; i <= movableEnd - segLen + 1; i += 1) {
        const segment = bestRoute.slice(i, i + segLen);
        const remainder = [...bestRoute.slice(0, i), ...bestRoute.slice(i + segLen)];
        const minInsert = movableStart;
        const maxInsert = remainder.length - Math.max(0, fixedEndCount);

        for (let insertAt = minInsert; insertAt <= maxInsert; insertAt += 1) {
          if (insertAt === i) {
            continue;
          }

          const candidate = [
            ...remainder.slice(0, insertAt),
            ...segment,
            ...remainder.slice(insertAt),
          ];
          const candidateScore = scoreRoute(candidate, anchorStart, anchorEnd, costGetter);

          if (candidateScore + 1e-6 < bestScore) {
            bestRoute = candidate;
            bestScore = candidateScore;
            improved = true;
            break;
          }
        }

        if (improved) {
          break;
        }
      }

      if (improved) {
        break;
      }
    }
  }

  return bestRoute;
}

function solveExactOpenTsp(nodes, anchorStart, anchorEnd, costGetter) {
  const n = nodes.length;
  if (n <= 1) {
    return [...nodes];
  }

  const startCosts = nodes.map((node) =>
    anchorStart ? getLegCost(anchorStart, node, costGetter) : 0,
  );
  const endCosts = nodes.map((node) =>
    anchorEnd ? getLegCost(node, anchorEnd, costGetter) : 0,
  );
  const pairCosts = Array.from({ length: n }, (_, fromIndex) =>
    Array.from({ length: n }, (_, toIndex) =>
      fromIndex === toIndex ? 0 : getLegCost(nodes[fromIndex], nodes[toIndex], costGetter),
    ),
  );

  const maskCount = 1 << n;
  const dp = Array.from({ length: maskCount }, () => new Float64Array(n).fill(Number.POSITIVE_INFINITY));
  const parent = Array.from({ length: maskCount }, () => new Int16Array(n).fill(-1));

  for (let i = 0; i < n; i += 1) {
    dp[1 << i][i] = startCosts[i];
  }

  for (let mask = 1; mask < maskCount; mask += 1) {
    for (let last = 0; last < n; last += 1) {
      if ((mask & (1 << last)) === 0) {
        continue;
      }

      const currentCost = dp[mask][last];
      if (!Number.isFinite(currentCost)) {
        continue;
      }

      for (let next = 0; next < n; next += 1) {
        if ((mask & (1 << next)) !== 0) {
          continue;
        }

        const nextMask = mask | (1 << next);
        const nextCost = currentCost + pairCosts[last][next];

        if (nextCost < dp[nextMask][next]) {
          dp[nextMask][next] = nextCost;
          parent[nextMask][next] = last;
        }
      }
    }
  }

  const fullMask = maskCount - 1;
  let bestLast = 0;
  let bestTotal = Number.POSITIVE_INFINITY;

  for (let last = 0; last < n; last += 1) {
    const total = dp[fullMask][last] + endCosts[last];
    if (total < bestTotal) {
      bestTotal = total;
      bestLast = last;
    }
  }

  const orderedIndices = [];
  let mask = fullMask;
  let cursor = bestLast;

  while (cursor !== -1) {
    orderedIndices.push(cursor);
    const prev = parent[mask][cursor];
    mask ^= 1 << cursor;
    cursor = prev;
  }

  orderedIndices.reverse();
  return orderedIndices.map((index) => nodes[index]);
}

export function optimizeRouteOrder(
  nodes,
  {
    startAnchor = null,
    endAnchor = null,
    costGetter = (from, to) => getTravelLeg(from, to, "walk"),
    fixedStartId = null,
    fixedEndId = null,
  } = {},
) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return [];
  }

  if (nodes.length === 1) {
    return [...nodes];
  }

  const fixedStartNode =
    fixedStartId !== null && fixedStartId !== undefined
      ? nodes.find((node) => String(node.id) === String(fixedStartId)) ?? null
      : null;
  const fixedEndNode =
    fixedEndId !== null &&
    fixedEndId !== undefined &&
    String(fixedEndId) !== String(fixedStartNode?.id ?? "")
      ? nodes.find((node) => String(node.id) === String(fixedEndId)) ?? null
      : null;

  const movable = nodes.filter(
    (node) =>
      String(node.id) !== String(fixedStartNode?.id ?? "") &&
      String(node.id) !== String(fixedEndNode?.id ?? ""),
  );

  if (movable.length <= 1) {
    return [
      ...(fixedStartNode ? [fixedStartNode] : []),
      ...movable,
      ...(fixedEndNode ? [fixedEndNode] : []),
    ];
  }

  const effectiveStartAnchor = fixedStartNode ?? startAnchor;
  const effectiveEndAnchor = fixedEndNode ?? endAnchor;

  let bestMovable;

  if (movable.length <= 10) {
    bestMovable = solveExactOpenTsp(
      movable,
      effectiveStartAnchor,
      effectiveEndAnchor,
      costGetter,
    );
  } else {
    const startCandidates = effectiveStartAnchor
      ? [...movable]
          .sort(
            (left, right) =>
              getLegCost(effectiveStartAnchor, left, costGetter) -
              getLegCost(effectiveStartAnchor, right, costGetter),
          )
          .slice(0, 4)
      : movable;

    bestMovable = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const startCandidate of startCandidates) {
      const seed = buildNearestNeighborSeed(
        movable,
        startCandidate,
        effectiveEndAnchor,
        costGetter,
      );
      const afterTwoOpt = twoOptRoute(
        seed,
        effectiveStartAnchor,
        effectiveEndAnchor,
        costGetter,
      );
      const afterOrOpt = orOptRoute(
        afterTwoOpt,
        effectiveStartAnchor,
        effectiveEndAnchor,
        costGetter,
      );
      const candidateScore = scoreRoute(
        afterOrOpt,
        effectiveStartAnchor,
        effectiveEndAnchor,
        costGetter,
      );

      if (candidateScore < bestScore) {
        bestScore = candidateScore;
        bestMovable = afterOrOpt;
      }
    }
  }

  return [
    ...(fixedStartNode ? [fixedStartNode] : []),
    ...bestMovable,
    ...(fixedEndNode ? [fixedEndNode] : []),
  ];
}

function splitOversizedCluster(cluster) {
  if (cluster.length <= WALK_CLUSTER_MAX_STOPS) {
    return [cluster];
  }

  // Project onto the cluster's longest axis so split sub-clusters stay spatially contiguous.
  let pointA = cluster[0];
  let pointB = cluster[0];
  let maxDist = -1;

  for (let i = 0; i < cluster.length; i += 1) {
    for (let j = i + 1; j < cluster.length; j += 1) {
      const dist = haversineDistanceKm(cluster[i], cluster[j]);
      if (dist > maxDist) {
        maxDist = dist;
        pointA = cluster[i];
        pointB = cluster[j];
      }
    }
  }

  const axisLat = Number(pointB.lat) - Number(pointA.lat);
  const axisLng = Number(pointB.lng) - Number(pointA.lng);
  const sorted = [...cluster].sort((left, right) => {
    const projLeft =
      (Number(left.lat) - Number(pointA.lat)) * axisLat +
      (Number(left.lng) - Number(pointA.lng)) * axisLng;
    const projRight =
      (Number(right.lat) - Number(pointA.lat)) * axisLat +
      (Number(right.lng) - Number(pointA.lng)) * axisLng;
    return projLeft - projRight;
  });
  const clusters = [];

  for (let index = 0; index < sorted.length; index += WALK_CLUSTER_MAX_STOPS) {
    clusters.push(sorted.slice(index, index + WALK_CLUSTER_MAX_STOPS));
  }

  return clusters;
}

function buildWalkClusters(nodes) {
  const visited = new Set();
  const clusters = [];

  for (const node of nodes) {
    if (visited.has(node.id)) {
      continue;
    }

    const queue = [node];
    const cluster = [];

    while (queue.length > 0) {
      const current = queue.shift();

      if (!current || visited.has(current.id)) {
        continue;
      }

      visited.add(current.id);
      cluster.push(current);

      for (const candidate of nodes) {
        if (visited.has(candidate.id)) {
          continue;
        }

        const distanceKm = haversineDistanceKm(current, candidate);
        if (distanceKm <= WALK_CLUSTER_MAX_DISTANCE_KM) {
          queue.push(candidate);
        }
      }
    }

    clusters.push(...splitOversizedCluster(cluster));
  }

  return clusters.map((cluster, index) => ({
    id: `cluster-${index + 1}`,
    nodes: cluster,
    center: getCentroid(cluster),
  }));
}

function buildClusterMap(clusters) {
  const clusterByStopId = new Map();

  for (const cluster of clusters) {
    for (const node of cluster.nodes) {
      clusterByStopId.set(node.id, cluster.id);
    }
  }

  return clusterByStopId;
}

function optimizePublicDay(
  nodes,
  transportType,
  startAnchor,
  endAnchor,
  { fixedStartId = null, fixedEndId = null } = {},
) {
  const costGetter = (from, to) => getTravelLeg(from, to, transportType);
  const orderedNodes = optimizeRouteOrder(nodes, {
    startAnchor,
    endAnchor,
    costGetter,
    fixedStartId,
    fixedEndId,
  });
  const legs = orderedNodes.map((node, index) =>
    index === orderedNodes.length - 1
      ? { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType }
      : costGetter(node, orderedNodes[index + 1]),
  );

  const startLeg =
    startAnchor && orderedNodes.length > 0
      ? costGetter(startAnchor, orderedNodes[0])
      : { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType };
  const endLeg =
    endAnchor && orderedNodes.length > 0
      ? costGetter(orderedNodes[orderedNodes.length - 1], endAnchor)
      : { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType };

  return {
    orderedNodes,
    legs,
    startLeg,
    endLeg,
    clusterCount: 0,
    clusterByStopId: null,
    fixedStartId,
    fixedEndId,
  };
}

function optimizeCarDay(
  nodes,
  startAnchor,
  endAnchor,
  { fixedStartId = null, fixedEndId = null } = {},
) {
  const fixedStartNode =
    fixedStartId !== null && fixedStartId !== undefined
      ? nodes.find((node) => String(node.id) === String(fixedStartId)) ?? null
      : null;
  const fixedEndNode =
    fixedEndId !== null &&
    fixedEndId !== undefined &&
    String(fixedEndId) !== String(fixedStartNode?.id ?? "")
      ? nodes.find((node) => String(node.id) === String(fixedEndId)) ?? null
      : null;

  const middleNodes = nodes.filter(
    (node) =>
      String(node.id) !== String(fixedStartNode?.id ?? "") &&
      String(node.id) !== String(fixedEndNode?.id ?? ""),
  );

  const clusters = buildWalkClusters(middleNodes);
  const clusterByStopId = buildClusterMap(clusters);
  const effectiveStartAnchor = fixedStartNode ?? startAnchor;
  const effectiveEndAnchor = fixedEndNode ?? endAnchor;

  const clusterRoute = optimizeRouteOrder(
    clusters.map((cluster) => ({
      id: cluster.id,
      ...cluster.center,
      cluster,
    })),
    {
      startAnchor: effectiveStartAnchor,
      endAnchor: effectiveEndAnchor,
      costGetter: (from, to) => getTravelLeg(from, to, "car"),
    },
  );

  const orderedNodes = [];
  if (fixedStartNode) {
    orderedNodes.push(fixedStartNode);
  }

  for (let clusterIndex = 0; clusterIndex < clusterRoute.length; clusterIndex += 1) {
    const clusterPoint = clusterRoute[clusterIndex];
    const cluster = clusterPoint.cluster;
    const prevPoint =
      orderedNodes.length > 0 ? orderedNodes[orderedNodes.length - 1] : effectiveStartAnchor;
    const nextPoint =
      clusterIndex + 1 < clusterRoute.length
        ? clusterRoute[clusterIndex + 1].center
        : effectiveEndAnchor;

    const internalRoute = optimizeRouteOrder(cluster.nodes, {
      startAnchor: prevPoint,
      endAnchor: nextPoint,
      costGetter: (from, to) => getTravelLeg(from, to, "car", { internalWalk: true }),
    });

    for (const node of internalRoute) {
      orderedNodes.push(node);
    }
  }

  if (fixedEndNode) {
    orderedNodes.push(fixedEndNode);
  }

  const legs = orderedNodes.map((node, index) => {
    const nextNode = orderedNodes[index + 1];

    if (!nextNode) {
      return { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: "car" };
    }

    const sameCluster =
      clusterByStopId.has(node.id) &&
      clusterByStopId.get(node.id) === clusterByStopId.get(nextNode.id);
    return getTravelLeg(node, nextNode, "car", { internalWalk: sameCluster });
  });

  const startLeg =
    startAnchor && orderedNodes.length > 0
      ? getTravelLeg(startAnchor, orderedNodes[0], "car")
      : { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: "car" };
  const endLeg =
    endAnchor && orderedNodes.length > 0
      ? getTravelLeg(orderedNodes[orderedNodes.length - 1], endAnchor, "car")
      : { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: "car" };

  return {
    orderedNodes,
    legs,
    startLeg,
    endLeg,
    clusterCount: clusters.filter((cluster) => cluster.nodes.length > 1).length,
    clusterByStopId,
    fixedStartId: fixedStartNode ? fixedStartNode.id : null,
    fixedEndId: fixedEndNode ? fixedEndNode.id : null,
  };
}

export function optimizeDayRoute(
  nodes,
  {
    transportType = "walk",
    startAnchor = null,
    endAnchor = null,
    fixedStartId = null,
    fixedEndId = null,
    pinLodgingEnd = true,
  } = {},
) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return {
      orderedNodes: [],
      legs: [],
      startLeg: { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType },
      endLeg: { distanceKm: 0, minutes: 0, rawMinutes: 0, kind: transportType },
      clusterCount: 0,
      clusterByStopId: null,
      fixedStartId: null,
      fixedEndId: null,
    };
  }

  let resolvedFixedEndId = fixedEndId;
  if (pinLodgingEnd && !resolvedFixedEndId && !endAnchor && nodes.length > 1) {
    const lodgingStops = nodes.filter((node) => node.category_key === "lodging");
    if (
      lodgingStops.length === 1 &&
      String(lodgingStops[0].id) !== String(fixedStartId ?? "")
    ) {
      resolvedFixedEndId = lodgingStops[0].id;
    }
  }

  if (transportType === "car") {
    return optimizeCarDay(nodes, startAnchor, endAnchor, {
      fixedStartId,
      fixedEndId: resolvedFixedEndId,
    });
  }

  return optimizePublicDay(nodes, transportType, startAnchor, endAnchor, {
    fixedStartId,
    fixedEndId: resolvedFixedEndId,
  });
}

function orderStopsByRequestedIds(nodes, requestedIds = []) {
  if (!Array.isArray(requestedIds) || requestedIds.length === 0) {
    return [...nodes];
  }

  const nodeById = new Map(nodes.map((node) => [String(node.id), node]));
  const ordered = requestedIds
    .map((id) => nodeById.get(String(id)))
    .filter(Boolean);
  const usedIds = new Set(ordered.map((node) => String(node.id)));
  const remaining = nodes.filter((node) => !usedIds.has(String(node.id)));

  return [...ordered, ...remaining];
}

function optimizeManualDay(nodes, transportType, startAnchor, endAnchor, requestedIds = []) {
  const orderedNodes = orderStopsByRequestedIds(nodes, requestedIds);
  const clusters = transportType === "car" ? buildWalkClusters(nodes) : [];
  const clusterByStopId = transportType === "car" ? buildClusterMap(clusters) : null;
  const legs = orderedNodes.map((node, index) => {
    const nextNode = orderedNodes[index + 1];

    if (!nextNode) {
      return { distanceKm: 0, minutes: 0, kind: transportType };
    }

    const sameCluster =
      transportType === "car" &&
      clusterByStopId &&
      clusterByStopId.get(node.id) === clusterByStopId.get(nextNode.id);

    return getTravelLeg(node, nextNode, transportType, { internalWalk: sameCluster });
  });

  const startLeg =
    startAnchor && orderedNodes.length > 0
      ? getTravelLeg(startAnchor, orderedNodes[0], transportType)
      : { distanceKm: 0, minutes: 0, kind: transportType };
  const endLeg =
    endAnchor && orderedNodes.length > 0
      ? getTravelLeg(orderedNodes[orderedNodes.length - 1], endAnchor, transportType)
      : { distanceKm: 0, minutes: 0, kind: transportType };

  return {
    orderedNodes,
    legs,
    startLeg,
    endLeg,
    clusterCount: clusters.filter((cluster) => cluster.nodes.length > 1).length,
    clusterByStopId,
  };
}

function estimateCongestion(stop, arrivalMinutes, tripTheme) {
  const hour = Math.floor(arrivalMinutes / 60);
  const lunchHour = Math.floor(parseTimeToMinutes(tripTheme.lunchTime ?? "12:00") / 60);
  const dinnerHour = Math.floor(parseTimeToMinutes(tripTheme.dinnerTime ?? "18:30") / 60);

  const baseByCategory = {
    transport: 60,
    cafe: 52,
    activity: 38,
    view: 44,
  };

  let score = baseByCategory[stop.category_key] ?? 45;

  if (hour >= 12 && hour <= 14) {
    score += 10;
  }

  if (hour >= 18 && hour <= 20) {
    score += 8;
  }

  if (stop.category_key === "cafe" && (hour === lunchHour || hour === dinnerHour)) {
    score += 15;
  }

  if (tripTheme.tags?.includes("맛집") && stop.category_key === "cafe") {
    score += 5;
  }

  return clamp(Math.round(score), 20, 95);
}

function buildWarnings({ totalTravelMinutes, totalWalkMinutes, stopCount }) {
  if (totalTravelMinutes >= 100 || stopCount >= 7) {
    return [
      {
        iconKey: "clock",
        title: "일정이 빡빡한 편입니다",
        description: "이동 시간이 길어질 수 있어 한두 곳은 여유 장소로 두는 편이 좋습니다.",
      },
    ];
  }

  if (totalWalkMinutes >= 45) {
    return [
      {
        iconKey: "footprints",
        title: "도보 이동이 긴 편입니다",
        description: "중간에 쉬어갈 장소를 하나 정도 확보해두면 일정이 더 안정적입니다.",
      },
    ];
  }

  return [];
}

function buildOptimizationScore(totalTravelMinutes, fatigueScore) {
  const raw = 100 - totalTravelMinutes * 0.22 - fatigueScore * 0.16;
  return clamp(Math.round(raw), 48, 98);
}

function isMealStop(stop) {
  return stop.category_key === "restaurant";
}

function isRestStop(stop) {
  return stop.category_key === "cafe";
}

function getDayTimeWindow(nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return {
      startMinutes: 10 * 60,
      endMinutes: 20 * 60,
    };
  }

  const startMinutes = Math.min(
    ...nodes.map((node) => parseTimeToMinutes(node.arrival_time)),
  );
  const endMinutes = Math.max(
    ...nodes.map((node) => {
      if (node.leave_time) {
        const leaveMinutes = parseTimeToMinutes(node.leave_time);
        return leaveMinutes;
      }

      return parseTimeToMinutes(node.arrival_time) + Number(node.stay_minutes ?? 0);
    }),
  );

  return {
    startMinutes,
    endMinutes: Math.max(endMinutes, startMinutes + 180),
  };
}

function clampToDayWindow(minutes, { startMinutes, endMinutes }, paddingMinutes = 45) {
  const lowerBound = startMinutes + paddingMinutes;
  const upperBound = endMinutes - paddingMinutes;

  if (upperBound <= lowerBound) {
    return Math.round((startMinutes + endMinutes) / 2);
  }

  return clamp(minutes, lowerBound, upperBound);
}

function getMealAndRestTargets(nodes, tripTheme) {
  const dayWindow = getDayTimeWindow(nodes);
  const lunchMinutes = clampToDayWindow(
    parseTimeToMinutes(tripTheme.lunchTime ?? "12:00"),
    dayWindow,
  );
  const dinnerMinutes = clampToDayWindow(
    parseTimeToMinutes(tripTheme.dinnerTime ?? "18:30"),
    dayWindow,
  );
  const hasDinnerSlot = dinnerMinutes - lunchMinutes >= 120;
  const cafeBaseMinutes = hasDinnerSlot
    ? Math.round((lunchMinutes + dinnerMinutes) / 2)
    : lunchMinutes + 120;
  const cafeMinutes = clampToDayWindow(cafeBaseMinutes, dayWindow, 30);

  return {
    lunchMinutes,
    dinnerMinutes,
    cafeMinutes,
    hasDinnerSlot,
  };
}

function getOrderedLeg(from, to, transportType, clusterByStopId) {
  if (!from || !to) {
    return { distanceKm: 0, minutes: 0, kind: transportType };
  }

  const sameCluster =
    transportType === "car" &&
    clusterByStopId &&
    clusterByStopId.get(from.id) === clusterByStopId.get(to.id);

  return getTravelLeg(from, to, transportType, { internalWalk: sameCluster });
}

function computeTotalTravelMinutes(nodes, { transportType, startAnchor, clusterByStopId }) {
  let total = 0;

  if (startAnchor && nodes[0]) {
    total += getOrderedLeg(startAnchor, nodes[0], transportType, clusterByStopId).minutes;
  }

  for (let index = 0; index < nodes.length - 1; index += 1) {
    total += getOrderedLeg(nodes[index], nodes[index + 1], transportType, clusterByStopId).minutes;
  }

  return total;
}

function scoreTimedOrder(nodes, {
  targetStopId,
  targetMinutes,
  transportType,
  startAnchor,
  clusterByStopId,
}) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  const originalStartMinutes = Math.min(
    ...nodes.map((node) => parseTimeToMinutes(node.arrival_time)),
  );
  let currentMinutes = originalStartMinutes;
  let totalTravelMinutes = 0;

  if (startAnchor && nodes[0]) {
    const startLeg = getOrderedLeg(startAnchor, nodes[0], transportType, clusterByStopId);
    currentMinutes += startLeg.minutes;
    totalTravelMinutes += startLeg.minutes;
  }

  let targetArrivalMinutes = null;

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];

    if (String(node.id) === String(targetStopId)) {
      targetArrivalMinutes = currentMinutes;
    }

    currentMinutes += Number(node.stay_minutes ?? 0);

    const nextNode = nodes[index + 1];
    if (nextNode) {
      const leg = getOrderedLeg(node, nextNode, transportType, clusterByStopId);
      currentMinutes += leg.minutes;
      totalTravelMinutes += leg.minutes;
    }
  }

  if (targetArrivalMinutes === null) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.abs(targetArrivalMinutes - targetMinutes) + totalTravelMinutes * 0.85;
}

function moveBestStopToTimeSlot(nodes, {
  predicate,
  targetMinutes,
  transportType,
  startAnchor,
  clusterByStopId,
  lockedIds,
  fixedStartId = null,
  fixedEndId = null,
}) {
  const candidates = nodes.filter(
    (node) => predicate(node) && !lockedIds.has(String(node.id)),
  );

  if (candidates.length === 0) {
    return nodes;
  }

  const baselineTravelMinutes = computeTotalTravelMinutes(nodes, {
    transportType,
    startAnchor,
    clusterByStopId,
  });

  let bestOrder = nodes;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestStopId = null;

  const hasFixedStart =
    fixedStartId !== null &&
    fixedStartId !== undefined &&
    nodes.length > 0 &&
    String(nodes[0].id) === String(fixedStartId);
  const hasFixedEnd =
    fixedEndId !== null &&
    fixedEndId !== undefined &&
    nodes.length > 1 &&
    String(nodes[nodes.length - 1].id) === String(fixedEndId);

  for (const candidate of candidates) {
    const baseOrder = nodes.filter((node) => String(node.id) !== String(candidate.id));
    const minIndex = hasFixedStart ? 1 : 0;
    const maxIndex = hasFixedEnd ? Math.max(minIndex, baseOrder.length - 1) : baseOrder.length;

    for (let index = minIndex; index <= maxIndex; index += 1) {
      const nextOrder = [
        ...baseOrder.slice(0, index),
        candidate,
        ...baseOrder.slice(index),
      ];
      const nextTravelMinutes = computeTotalTravelMinutes(nextOrder, {
        transportType,
        startAnchor,
        clusterByStopId,
      });

      if (nextTravelMinutes - baselineTravelMinutes > 20) {
        continue;
      }

      const score = scoreTimedOrder(nextOrder, {
        targetStopId: candidate.id,
        targetMinutes,
        transportType,
        startAnchor,
        clusterByStopId,
      });

      if (score < bestScore) {
        bestOrder = nextOrder;
        bestScore = score;
        bestStopId = candidate.id;
      }
    }
  }

  if (bestStopId !== null) {
    lockedIds.add(String(bestStopId));
  }

  return bestOrder;
}

function applyMealAndRestSlots(routeResult, {
  transportType,
  startAnchor,
  tripTheme,
}) {
  let orderedNodes = [...routeResult.orderedNodes];
  const lockedIds = new Set();

  if (routeResult.fixedStartId !== null && routeResult.fixedStartId !== undefined) {
    lockedIds.add(String(routeResult.fixedStartId));
  }
  if (routeResult.fixedEndId !== null && routeResult.fixedEndId !== undefined) {
    lockedIds.add(String(routeResult.fixedEndId));
  }

  const {
    lunchMinutes,
    dinnerMinutes,
    cafeMinutes,
    hasDinnerSlot,
  } = getMealAndRestTargets(orderedNodes, tripTheme);

  orderedNodes = moveBestStopToTimeSlot(orderedNodes, {
    predicate: isMealStop,
    targetMinutes: lunchMinutes,
    transportType,
    startAnchor,
    clusterByStopId: routeResult.clusterByStopId,
    lockedIds,
    fixedStartId: routeResult.fixedStartId,
    fixedEndId: routeResult.fixedEndId,
  });

  if (hasDinnerSlot) {
    orderedNodes = moveBestStopToTimeSlot(orderedNodes, {
      predicate: isMealStop,
      targetMinutes: dinnerMinutes,
      transportType,
      startAnchor,
      clusterByStopId: routeResult.clusterByStopId,
      lockedIds,
      fixedStartId: routeResult.fixedStartId,
      fixedEndId: routeResult.fixedEndId,
    });
  }

  orderedNodes = moveBestStopToTimeSlot(orderedNodes, {
    predicate: isRestStop,
    targetMinutes: cafeMinutes,
    transportType,
    startAnchor,
    clusterByStopId: routeResult.clusterByStopId,
    lockedIds,
    fixedStartId: routeResult.fixedStartId,
    fixedEndId: routeResult.fixedEndId,
  });

  return {
    ...routeResult,
    orderedNodes,
  };
}

export function getDayTargets(totalStops, dayCount) {
  if (dayCount <= 0) {
    return [];
  }

  if (totalStops <= 0) {
    return Array.from({ length: dayCount }, () => 0);
  }

  if (dayCount === 1) {
    return [totalStops];
  }

  if (totalStops <= dayCount) {
    return Array.from({ length: dayCount }, (_, index) => (index < totalStops ? 1 : 0));
  }

  const weights = Array.from({ length: dayCount }, (_, index) => {
    if (dayCount === 2) {
      return 1;
    }

    if (index === 0 || index === dayCount - 1) {
      return 0.85;
    }

    return 1.15;
  });
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const targets = weights.map((weight) =>
    Math.max(1, Math.floor((totalStops * weight) / weightSum)),
  );

  while (targets.reduce((sum, target) => sum + target, 0) < totalStops) {
    let bestIndex = 0;
    let bestRatio = Number.POSITIVE_INFINITY;

    for (let index = 0; index < targets.length; index += 1) {
      const ratio = targets[index] / weights[index];
      if (ratio < bestRatio) {
        bestIndex = index;
        bestRatio = ratio;
      }
    }

    targets[bestIndex] += 1;
  }

  while (targets.reduce((sum, target) => sum + target, 0) > totalStops) {
    let bestIndex = targets.findIndex((target) => target > 1);

    if (bestIndex < 0) {
      break;
    }

    for (let index = 0; index < targets.length; index += 1) {
      if (targets[index] > targets[bestIndex] && targets[index] > 1) {
        bestIndex = index;
      }
    }

    targets[bestIndex] -= 1;
  }

  return targets;
}

function getClusterCenter(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return null;
  }

  return {
    lat: stops.reduce((sum, stop) => sum + Number(stop.lat), 0) / stops.length,
    lng: stops.reduce((sum, stop) => sum + Number(stop.lng), 0) / stops.length,
  };
}

function chooseFarthestStop(stops, seeds) {
  return stops.reduce((best, stop) => {
    const nearestSeedDistance =
      seeds.length === 0
        ? 0
        : Math.min(...seeds.map((seed) => haversineDistanceKm(stop, seed)));

    if (!best || nearestSeedDistance > best.distance) {
      return { stop, distance: nearestSeedDistance };
    }

    return best;
  }, null)?.stop ?? stops[0];
}

function computeTripDiameterKm(stops) {
  let maxDistance = 0;

  for (let i = 0; i < stops.length; i += 1) {
    for (let j = i + 1; j < stops.length; j += 1) {
      const dist = haversineDistanceKm(stops[i], stops[j]);
      if (dist > maxDistance) {
        maxDistance = dist;
      }
    }
  }

  return maxDistance;
}

export function buildDayBuckets(stops, dayRows, startPoint = null, endPoint = null) {
  if (!Array.isArray(dayRows) || dayRows.length === 0) {
    return [];
  }

  if (!Array.isArray(stops) || stops.length === 0) {
    return dayRows.map((dayRow) => ({
      dayRow,
      target: 0,
      stops: [],
    }));
  }

  if (dayRows.length === 1) {
    return [
      {
        dayRow: dayRows[0],
        target: stops.length,
        stops: [...stops],
      },
    ];
  }

  const targets = getDayTargets(stops.length, dayRows.length);
  const activeClusterCount = Math.min(dayRows.length, stops.length);
  const coreStops = stops.filter((stop) => !isMealStop(stop) && !isRestStop(stop));
  const mealStops = stops.filter(isMealStop);
  const restStops = stops.filter(isRestStop);
  const seedSource = coreStops.length > 0 ? coreStops : stops;
  const seeds = [];

  const validStart = hasValidCoordinates(startPoint) ? startPoint : null;
  const validEnd = hasValidCoordinates(endPoint) ? endPoint : null;

  if (seedSource.length > 0) {
    const firstSeed = validStart
      ? seedSource.reduce((best, stop) =>
          !best || haversineDistanceKm(validStart, stop) < haversineDistanceKm(validStart, best)
            ? stop
            : best,
        null)
      : seedSource[0];

    if (firstSeed) {
      seeds.push(firstSeed);
    }

    while (seeds.length < activeClusterCount && seeds.length < seedSource.length) {
      const nextSeed = chooseFarthestStop(
        seedSource.filter((stop) => !seeds.some((seed) => seed.id === stop.id)),
        seeds,
      );

      if (!nextSeed) {
        break;
      }

      seeds.push(nextSeed);
    }

    while (seeds.length < activeClusterCount) {
      const nextSeed = chooseFarthestStop(
        stops.filter((stop) => !seeds.some((seed) => seed.id === stop.id)),
        seeds,
      );

      if (!nextSeed) {
        break;
      }

      seeds.push(nextSeed);
    }
  }

  const diameterKm = Math.max(1, computeTripDiameterKm(stops));
  const capacityPenaltyWeight = Math.max(2, diameterKm * 0.45);
  const mealPenaltyWeight = Math.max(1.5, diameterKm * 0.25);
  const restPenaltyWeight = Math.max(1.0, diameterKm * 0.18);

  const assignIntoClusters = (centers) => {
    const clusters = Array.from({ length: activeClusterCount }, (_, index) => ({
      target: targets[index] ?? Math.ceil(stops.length / Math.max(1, activeClusterCount)),
      center: centers[index],
      stops: [],
    }));

    const seededIds = new Set();
    seeds.forEach((seed, index) => {
      if (clusters[index] && !seededIds.has(seed.id)) {
        clusters[index].stops.push(seed);
        seededIds.add(seed.id);
      }
    });

    const assignStop = (stop, options = {}) => {
      const { preferMealBalance = false, preferRestBalance = false } = options;
      const candidates = clusters
        .map((cluster, index) => {
          const currentCenter = getClusterCenter(cluster.stops) ?? cluster.center;
          const currentMealCount = cluster.stops.filter(isMealStop).length;
          const currentRestCount = cluster.stops.filter(isRestStop).length;
          const overCapacity = Math.max(0, cluster.stops.length - cluster.target + 1);
          const capacityPenalty =
            cluster.stops.length >= cluster.target ? capacityPenaltyWeight * overCapacity : 0;
          const mealPenalty = preferMealBalance && currentMealCount >= 2 ? mealPenaltyWeight : 0;
          const restPenalty = preferRestBalance && currentRestCount >= 1 ? restPenaltyWeight : 0;
          const distance = currentCenter ? haversineDistanceKm(stop, currentCenter) : index;

          return {
            cluster,
            score: distance + capacityPenalty + mealPenalty + restPenalty,
          };
        })
        .sort((left, right) => left.score - right.score);

      candidates[0]?.cluster.stops.push(stop);
    };

    coreStops
      .filter((stop) => !seededIds.has(stop.id))
      .forEach((stop) => assignStop(stop));
    mealStops
      .filter((stop) => !seededIds.has(stop.id))
      .forEach((stop) => assignStop(stop, { preferMealBalance: true }));
    restStops
      .filter((stop) => !seededIds.has(stop.id))
      .forEach((stop) => assignStop(stop, { preferRestBalance: true }));

    return clusters;
  };

  let centers = seeds.map((seed) => ({ lat: Number(seed.lat), lng: Number(seed.lng) }));
  let clusters = assignIntoClusters(centers);

  // K-means style refinement stabilizes cluster boundaries before ordering days.
  for (let iteration = 0; iteration < 5; iteration += 1) {
    const nextCenters = clusters.map(
      (cluster, index) => getClusterCenter(cluster.stops) ?? centers[index],
    );
    const shifted = nextCenters.some(
      (center, index) =>
        center &&
        centers[index] &&
        haversineDistanceKm(center, centers[index]) > 0.05,
    );

    if (!shifted) {
      break;
    }

    centers = nextCenters;
    clusters = assignIntoClusters(centers);
  }

  // Order clusters along an open path from startPoint to endPoint so consecutive days do not backtrack.
  const clusterNodes = clusters
    .filter((cluster) => cluster.stops.length > 0)
    .map((cluster, index) => {
      const center = getClusterCenter(cluster.stops) ?? cluster.center ?? stops[0];
      return {
        id: `day-cluster-${index}`,
        lat: Number(center.lat),
        lng: Number(center.lng),
        cluster,
      };
    });

  const orderedClusterNodes = optimizeRouteOrder(clusterNodes, {
    startAnchor: validStart,
    endAnchor: validEnd,
    costGetter: (from, to) => {
      const distanceKm = haversineDistanceKm(from, to);
      return { distanceKm, minutes: distanceKm, rawMinutes: distanceKm, kind: "cluster" };
    },
  });

  return dayRows.map((dayRow, index) => {
    const cluster = orderedClusterNodes[index]?.cluster ?? null;
    return {
      dayRow,
      target: targets[index] ?? 0,
      stops: cluster ? cluster.stops : [],
    };
  });
}

async function redistributeStopsByDay(connection, dayRows, stopRows, startPoint) {
  if (dayRows.length <= 1 || stopRows.length <= 1) {
    return stopRows;
  }

  const validStops = stopRows.filter((stop) => hasValidCoordinates(stop));

  if (validStops.length <= 1) {
    return stopRows;
  }

  const buckets = buildDayBuckets(validStops, dayRows, startPoint);
  const dayIdByStopId = new Map();

  for (const bucket of buckets) {
    bucket.stops.forEach((stop) => {
      dayIdByStopId.set(Number(stop.id), bucket.dayRow.id);
    });
  }

  for (const stop of stopRows) {
    const nextDayId = dayIdByStopId.get(Number(stop.id));

    if (nextDayId && Number(nextDayId) !== Number(stop.trip_day_id)) {
      await connection.execute(
        `
          UPDATE trip_stops
          SET trip_day_id = ?
          WHERE id = ?
        `,
        [nextDayId, stop.id],
      );

      stop.trip_day_id = nextDayId;
      stop.day_number =
        dayRows.find((dayRow) => Number(dayRow.id) === Number(nextDayId))?.day_number ??
        stop.day_number;
    }
  }

  return stopRows;
}

async function buildRouteSegments({
  orderedNodes,
  startAnchor,
  endAnchor,
  transportType,
  clusterByStopId,
  travelRegion,
}) {
  const segments = [];

  if (startAnchor && orderedNodes.length > 0) {
    const firstStop = orderedNodes[0];
    const firstMode =
      transportType === "car" ? "car" : transportType === "walk" ? "walk" : transportType;
    const segment = await fetchRouteSegment(startAnchor, firstStop, firstMode, travelRegion);
    segments.push({
      id: `start-${firstStop.id}`,
      label: `${startAnchor.name} → ${firstStop.name}`,
      mode: segment.mode,
      distanceKm: segment.distanceKm,
      travelMinutes: segment.minutes,
      path: segment.path,
    });
  }

  for (let index = 0; index < orderedNodes.length - 1; index += 1) {
    const current = orderedNodes[index];
    const next = orderedNodes[index + 1];
    const sameCluster =
      transportType === "car" &&
      clusterByStopId &&
      clusterByStopId.get(current.id) === clusterByStopId.get(next.id);
    const kind =
      transportType === "car"
        ? sameCluster
          ? "walk"
          : "car"
        : transportType === "walk"
          ? "walk"
          : transportType;
    const segment = await fetchRouteSegment(current, next, kind, travelRegion);

    segments.push({
      id: `${current.id}-${next.id}`,
      label: `${current.name} → ${next.name}`,
      mode: segment.mode,
      distanceKm: segment.distanceKm,
      travelMinutes: segment.minutes,
      path: segment.path,
    });
  }

  if (endAnchor && orderedNodes.length > 0) {
    const lastStop = orderedNodes[orderedNodes.length - 1];
    const lastMode =
      transportType === "car" ? "car" : transportType === "walk" ? "walk" : transportType;
    const segment = await fetchRouteSegment(lastStop, endAnchor, lastMode, travelRegion);
    segments.push({
      id: `${lastStop.id}-end`,
      label: `${lastStop.name} → ${endAnchor.name}`,
      mode: segment.mode,
      distanceKm: segment.distanceKm,
      travelMinutes: segment.minutes,
      path: segment.path,
    });
  }

  return segments;
}

function mapPositionForIndex(index) {
  return MAP_POSITIONS[index] ?? {
    x: 24 + (index % 4) * 14,
    y: 28 + Math.floor(index / 4) * 18,
  };
}

function toRouteAnchor(point) {
  if (!point) {
    return null;
  }

  const lat = Number(point.lat);
  const lng = Number(point.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    name: String(point.name ?? "").trim() || String(point.address ?? "").trim() || "이전 장소",
    address: String(point.address ?? "").trim(),
    lat,
    lng,
  };
}

async function updateDayRoute(connection, dayId, routeResult, routeSegments, tripTheme) {
  const originalStartMinutes =
    routeResult.orderedNodes.length > 0
      ? Math.min(...routeResult.orderedNodes.map((node) => parseTimeToMinutes(node.arrival_time)))
      : 10 * 60;
  const startSegment = routeSegments.find((segment) => segment.id.startsWith("start-")) ?? null;
  const endSegment = routeSegments.find((segment) => segment.id.endsWith("-end")) ?? null;
  const betweenSegments = routeSegments.filter(
    (segment) => !segment.id.startsWith("start-") && !segment.id.endsWith("-end"),
  );

  let currentMinutes = originalStartMinutes + (startSegment?.travelMinutes ?? 0);
  let walkMinutes = startSegment?.mode === "walk" ? startSegment.travelMinutes : 0;

  for (const [index, stop] of routeResult.orderedNodes.entries()) {
    const nextSegment = betweenSegments[index] ?? {
      distanceKm: 0,
      travelMinutes: 0,
      mode: stop.transport_type,
    };
    const arrivalTime = formatMinutesToTime(currentMinutes);
    const leaveTime = formatMinutesToTime(currentMinutes + Number(stop.stay_minutes ?? 0));
    const position = mapPositionForIndex(index);

    if (nextSegment.mode === "walk") {
      walkMinutes += nextSegment.travelMinutes;
    }

    await connection.execute(
      `
        UPDATE trip_stops
        SET
          stop_order = ?,
          arrival_time = ?,
          leave_time = ?,
          travel_minutes_from_prev = ?,
          distance_km_from_prev = ?,
          congestion_score = ?,
          transport_type = ?,
          map_x = ?,
          map_y = ?
        WHERE id = ?
      `,
      [
        index + 1,
        arrivalTime,
        leaveTime,
        nextSegment.travelMinutes,
        nextSegment.distanceKm,
        0,
        stop.transport_type,
        position.x,
        position.y,
        stop.id,
      ],
    );

    currentMinutes += Number(stop.stay_minutes ?? 0) + nextSegment.travelMinutes;
  }

  return {
    totalDistanceKm: roundTo(
      (startSegment?.distanceKm ?? 0) +
        betweenSegments.reduce((sum, segment) => sum + segment.distanceKm, 0) +
        (endSegment?.distanceKm ?? 0),
      2,
    ),
    totalTravelMinutes:
      (startSegment?.travelMinutes ?? 0) +
      betweenSegments.reduce((sum, segment) => sum + segment.travelMinutes, 0) +
      (endSegment?.travelMinutes ?? 0),
    totalWalkMinutes:
      walkMinutes + (endSegment?.mode === "walk" ? endSegment.travelMinutes : 0),
  };
}

function getDominantTransportType(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return "walk";
  }

  const counts = new Map();
  let bestMode = stops[0].transport_type ?? "walk";
  let bestCount = 0;

  for (const stop of stops) {
    const mode = stop.transport_type ?? "walk";
    const nextCount = (counts.get(mode) ?? 0) + 1;
    counts.set(mode, nextCount);
    if (nextCount > bestCount) {
      bestCount = nextCount;
      bestMode = mode;
    }
  }

  return bestMode;
}

export async function optimizeTripRoute(userId, tripId, options = {}) {
  const db = getDbPool();
  const connection = await db.getConnection();
  const tripIdNumber = Number(tripId);
  const manualOrderByDay = options?.manualOrderByDay ?? {};

  try {
    const [tripRows] = await connection.execute(
      `
        SELECT id, days, theme_json
        FROM trips
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      [tripIdNumber, userId],
    );

    const trip = tripRows[0];
    if (!trip) {
      return false;
    }

    const [dayRows] = await connection.execute(
      `
        SELECT id, day_number
        FROM trip_days
        WHERE trip_id = ?
        ORDER BY day_number ASC
      `,
      [tripIdNumber],
    );

    const [stopRows] = await connection.execute(
      `
        SELECT
          ts.id,
          ts.trip_day_id,
          td.day_number,
          ts.arrival_time,
          ts.leave_time,
          ts.stay_minutes,
          ts.transport_type,
          ts.category_key,
          ts.category_label,
          ts.is_forked,
          p.name,
          p.address,
          p.lat,
          p.lng
        FROM trip_stops ts
        INNER JOIN trip_days td ON td.id = ts.trip_day_id
        INNER JOIN places p ON p.id = ts.place_id
        WHERE td.trip_id = ?
        ORDER BY td.day_number ASC, ts.stop_order ASC, ts.id ASC
      `,
      [tripIdNumber],
    );

    const theme = parseJsonValue(trip.theme_json, {});
    const travelRegion = theme.travelRegion ?? "korea";
    const startPoint = normalizeLocationPoint(theme.startPoint);
    const endPoint = null;
    const shouldAutoDistribute = Object.keys(manualOrderByDay).length === 0;
    const stopsByDay = new Map();
    const invalidStopsByDay = new Map();

    await connection.beginTransaction();

    const distributedStopRows = shouldAutoDistribute
      ? await redistributeStopsByDay(connection, dayRows, stopRows, startPoint)
      : stopRows;

    for (const stop of distributedStopRows) {
      if (!hasValidCoordinates(stop)) {
        const invalidDayStops = invalidStopsByDay.get(stop.day_number) ?? [];
        invalidDayStops.push(stop);
        invalidStopsByDay.set(stop.day_number, invalidDayStops);
        continue;
      }

      const dayStops = stopsByDay.get(stop.day_number) ?? [];
      dayStops.push({
        ...stop,
        lat: Number(stop.lat),
        lng: Number(stop.lng),
      });
      stopsByDay.set(stop.day_number, dayStops);
    }

    let totalDistanceKm = 0;
    let totalTravelMinutes = 0;
    let totalWalkMinutes = 0;
    let totalStopCount = 0;
    let carClusterCount = 0;
    let dominantTransportType = "walk";
    const routeSegmentsByDay = {};
    let carryOverStartAnchor = toRouteAnchor(startPoint);

    for (const dayRow of dayRows) {
      const dayStops = stopsByDay.get(dayRow.day_number) ?? [];
      const invalidDayStops = invalidStopsByDay.get(dayRow.day_number) ?? [];

      if (dayStops.length === 0 && invalidDayStops.length === 0) {
        continue;
      }

      const transportType = getDominantTransportType(
        dayStops.length > 0 ? dayStops : invalidDayStops,
      );
      dominantTransportType = transportType;
      const requestedOrderIds = manualOrderByDay[String(dayRow.day_number)] ?? null;
      const dayStartAnchor = dayRow.day_number === 1 ? toRouteAnchor(startPoint) : carryOverStartAnchor;
      let routeResult = Array.isArray(requestedOrderIds)
        ? optimizeManualDay(
            dayStops,
            transportType,
            dayStartAnchor,
            dayRow.day_number === dayRows.length ? endPoint : null,
            requestedOrderIds,
          )
        : optimizeDayRoute(dayStops, {
            transportType,
            startAnchor: dayStartAnchor,
            endAnchor: dayRow.day_number === dayRows.length ? endPoint : null,
          });

      if (!Array.isArray(requestedOrderIds) && routeResult.orderedNodes.length > 0) {
        routeResult = applyMealAndRestSlots(routeResult, {
          transportType,
          startAnchor: dayStartAnchor,
          tripTheme: theme,
        });
      }

      const routeSegments = await buildRouteSegments({
        orderedNodes: routeResult.orderedNodes,
        startAnchor: dayStartAnchor,
        endAnchor: dayRow.day_number === dayRows.length ? endPoint : null,
        transportType,
        clusterByStopId: routeResult.clusterByStopId,
        travelRegion,
      });
      routeSegmentsByDay[String(dayRow.day_number)] = routeSegments;

      const dayMetrics = await updateDayRoute(
        connection,
        dayRow.id,
        routeResult,
        routeSegments,
        theme,
      );

      // Keep stops without valid coordinates at the end of the day without distorting route distances.
      for (const [invalidIndex, invalidStop] of invalidDayStops.entries()) {
        const orderIndex = routeResult.orderedNodes.length + invalidIndex;
        const position = mapPositionForIndex(orderIndex);

        await connection.execute(
          `
            UPDATE trip_stops
            SET
              stop_order = ?,
              travel_minutes_from_prev = 0,
              distance_km_from_prev = 0,
              map_x = ?,
              map_y = ?
            WHERE id = ?
          `,
          [orderIndex + 1, position.x, position.y, invalidStop.id],
        );
      }

      totalDistanceKm += dayMetrics.totalDistanceKm;
      totalTravelMinutes += dayMetrics.totalTravelMinutes;
      totalWalkMinutes += dayMetrics.totalWalkMinutes;
      totalStopCount += routeResult.orderedNodes.length + invalidDayStops.length;
      carClusterCount += routeResult.clusterCount;

      const lastNode = routeResult.orderedNodes[routeResult.orderedNodes.length - 1];
      carryOverStartAnchor = toRouteAnchor(lastNode) ?? carryOverStartAnchor;
    }

    const fatigueScore = clamp(
      Math.round(totalWalkMinutes * 0.9 + totalTravelMinutes * 0.2 + carClusterCount * 6),
      18,
      96,
    );
    const warnings = buildWarnings({
      transportType: dominantTransportType,
      totalTravelMinutes,
      totalWalkMinutes,
      clusterCount: carClusterCount,
      stopCount: totalStopCount,
    });
    const optimizationScore = buildOptimizationScore(totalTravelMinutes, fatigueScore);

    await connection.execute(
      `
        INSERT INTO trip_analyses (
          id,
          trip_id,
          total_distance_km,
          total_travel_minutes,
          optimization_score,
          fatigue_score,
          warning_json,
          analyzed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      `,
      [
        createId(),
        tripIdNumber,
        roundTo(totalDistanceKm, 2),
        Math.round(totalTravelMinutes),
        optimizationScore,
        fatigueScore,
        JSON.stringify({
          warnings,
          routeSegmentsByDay,
        }),
      ],
    );

    await connection.execute(
      `
        UPDATE trips
        SET status = 'optimized'
        WHERE id = ? AND user_id = ?
      `,
      [tripIdNumber, userId],
    );

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
