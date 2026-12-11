import { getDbPool } from "../../database/mysql.js";
// Fallback reuses the app's existing straight-line formulas instead of copying them.
import { getTravelLeg } from "../trips/trips.optimizer.js";

// --- Constants (exported so the scheduler and tests can read them) ---

// Parking + walking to the car, added to every car leg longer than CAR_WALK_MAX_KM. Planning value, not measured.
export const CAR_OVERHEAD_MINUTES = 8;
export const CAR_WALK_MAX_KM = 0.45;

// Transit estimate: no free Korean transit router, so the in-vehicle time is derived from the OSRM car
// road distance. All values are planning assumptions, NOT verified against a published source here:
//  - TRANSIT_SPEED_KMH: effective door-to-stop speed of metro/bus mixed trips incl. dwell and transfers.
//    Seoul metro's scheduled average speed is commonly quoted in the low 30s km/h and Seoul city buses
//    around 20 km/h; I could not confirm either figure from an official source, so 24 is a blend.
//  - TRANSIT_ACCESS_EGRESS_MINUTES: walk to the stop plus walk from the stop (about 400 m each at 5 km/h).
//  - TRANSIT_WAIT_MINUTES: half of a typical 8 minute urban headway.
export const TRANSIT_SPEED_KMH = 24;
export const TRANSIT_ACCESS_EGRESS_MINUTES = 8;
export const TRANSIT_WAIT_MINUTES = 4;
export const TRANSIT_WALK_MAX_KM = 0.8;

const DEFAULT_URLS = { car: "http://127.0.0.1:5001", walk: "http://127.0.0.1:5002" };
const OSRM_TIMEOUT_MS = 8000;

export function pointKey(point) {
  return `${Number(point.lat).toFixed(5)},${Number(point.lng).toFixed(5)}`;
}

function osrmUrl(profile, options) {
  const fromOptions = profile === "car" ? options.carUrl : options.footUrl;
  const fromEnv = profile === "car" ? process.env.OSRM_CAR_URL : process.env.OSRM_FOOT_URL;
  return (fromOptions || fromEnv || DEFAULT_URLS[profile]).replace(/\/+$/, "");
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

// --- Cache (all failures are swallowed: a broken cache must not break planning) ---

async function readCache(db, profile, keys) {
  const cached = new Map();
  try {
    const [rows] = await db.query(
      "SELECT from_key, to_key, minutes, km FROM travel_time_cache WHERE mode = ? AND from_key IN (?) AND to_key IN (?)",
      [profile, keys, keys],
    );
    for (const row of rows ?? []) {
      cached.set(`${row.from_key}|${row.to_key}`, { minutes: Number(row.minutes), km: Number(row.km) });
    }
  } catch {
    // no cache
  }
  return cached;
}

async function writeCache(db, profile, entries) {
  if (entries.length === 0) return;
  try {
    await db.query(
      "INSERT INTO travel_time_cache (mode, from_key, to_key, minutes, km, source) VALUES ? " +
        "ON DUPLICATE KEY UPDATE minutes = VALUES(minutes), km = VALUES(km), source = VALUES(source), created_at = CURRENT_TIMESTAMP",
      [entries.map((e) => [profile, e.from, e.to, e.minutes, e.km, "osrm"])],
    );
  } catch {
    // cache is best effort
  }
}

// --- OSRM ---

async function fetchOsrmTable(fetchFn, baseUrl, profile, points) {
  const coords = points.map((p) => `${Number(p.lng).toFixed(5)},${Number(p.lat).toFixed(5)}`).join(";");
  const url = `${baseUrl}/table/v1/${profile === "car" ? "driving" : "walking"}/${coords}?annotations=duration,distance`;
  const response = await fetchFn(url, { signal: AbortSignal.timeout(OSRM_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`OSRM ${response.status}`);
  const body = await response.json();
  if (body.code !== "Ok" || !Array.isArray(body.durations) || !Array.isArray(body.distances)) {
    throw new Error(`OSRM ${body.code}`);
  }
  return body;
}

function straightLine(from, to, kind) {
  const leg = getTravelLeg(from, to, kind);
  return { minutes: leg.rawMinutes ?? leg.minutes, km: leg.distanceKm };
}

// Raw (profile-only) matrix for "walk" or "car": cache first, one OSRM table for the rest, estimate last.
// Returns { minutes, km, osrmPairs, estimatePairs } with unrounded numbers.
async function rawMatrix(points, profile, options, ctx) {
  const n = points.length;
  const keys = points.map(pointKey);
  const minutes = Array.from({ length: n }, () => Array(n).fill(0));
  const km = Array.from({ length: n }, () => Array(n).fill(0));
  const stats = { osrm: 0, estimate: 0 };
  const cached = await readCache(ctx.db, profile, [...new Set(keys)]);

  const missing = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (keys[i] === keys[j]) continue;
      const hit = cached.get(`${keys[i]}|${keys[j]}`);
      if (hit) {
        minutes[i][j] = hit.minutes;
        km[i][j] = hit.km;
        stats.osrm++;
      } else {
        missing.push([i, j]);
      }
    }
  }
  if (missing.length === 0) return { minutes, km, stats };

  let table = null;
  try {
    table = await fetchOsrmTable(ctx.fetch, osrmUrl(profile, options), profile, points);
  } catch {
    table = null;
  }

  const fresh = [];
  for (const [i, j] of missing) {
    const seconds = table?.durations?.[i]?.[j];
    const meters = table?.distances?.[i]?.[j];
    if (Number.isFinite(seconds) && Number.isFinite(meters)) {
      minutes[i][j] = seconds / 60;
      km[i][j] = meters / 1000;
      stats.osrm++;
      fresh.push({ from: keys[i], to: keys[j], minutes: round(seconds / 60, 2), km: round(meters / 1000, 3) });
    } else {
      const est = straightLine(points[i], points[j], profile === "car" ? "car" : "walk");
      // The estimate for "car" already contains the parking overhead; strip it so it is added once below.
      minutes[i][j] = profile === "car" ? Math.max(0, est.minutes - CAR_FALLBACK_OVERHEAD) : est.minutes;
      km[i][j] = est.km;
      stats.estimate++;
    }
  }
  await writeCache(ctx.db, profile, fresh);
  return { minutes, km, stats };
}

// The legacy car estimate bakes in its own parking penalty (trips.optimizer.js CAR_PARKING_PENALTY_MINUTES = 10, not exported).
const CAR_FALLBACK_OVERHEAD = 10;

function combineSource(stats) {
  if (stats.estimate === 0) return "osrm";
  if (stats.osrm === 0) return "estimate";
  return "mixed";
}

/**
 * points: [{ id, lat, lng }], mode: "walk" | "transit" | "car"
 * options: { fetch, db, carUrl, footUrl, carOverheadMinutes }  (all optional; tests inject fetch and db)
 * Never throws; falls back to straight-line estimates when OSRM is unreachable.
 */
export async function getTravelMatrix(points, mode, options = {}) {
  const n = points.length;
  const ctx = { fetch: options.fetch ?? globalThis.fetch, db: options.db ?? getDbPool() };
  const overhead = options.carOverheadMinutes ?? CAR_OVERHEAD_MINUTES;
  const minutes = Array.from({ length: n }, () => Array(n).fill(0));
  const km = Array.from({ length: n }, () => Array(n).fill(0));
  if (n < 2) return { minutes, km, source: "osrm" };

  let stats = { osrm: 0, estimate: 0 };
  try {
    const walk = await rawMatrix(points, "walk", options, ctx);
    stats = { ...walk.stats };
    if (mode === "walk") {
      fill(minutes, km, n, (i, j) => [walk.minutes[i][j], walk.km[i][j]]);
    } else {
      const car = await rawMatrix(points, "car", options, ctx);
      stats = { osrm: walk.stats.osrm + car.stats.osrm, estimate: walk.stats.estimate + car.stats.estimate };
      if (mode === "car") {
        fill(minutes, km, n, (i, j) =>
          car.km[i][j] <= CAR_WALK_MAX_KM
            ? [walk.minutes[i][j], walk.km[i][j]]
            : [car.minutes[i][j] + overhead, car.km[i][j]],
        );
      } else {
        // transit: road distance from the car profile, estimated ride time on top of access, egress and waiting.
        fill(minutes, km, n, (i, j) => {
          const roadKm = car.km[i][j];
          const ride = TRANSIT_ACCESS_EGRESS_MINUTES + TRANSIT_WAIT_MINUTES + (roadKm / TRANSIT_SPEED_KMH) * 60;
          if (roadKm <= TRANSIT_WALK_MAX_KM || walk.minutes[i][j] <= ride) {
            return [walk.minutes[i][j], walk.km[i][j]];
          }
          return [ride, roadKm];
        });
      }
    }
  } catch {
    return estimateOnly(points, mode);
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      minutes[i][j] = i === j ? 0 : Math.max(1, Math.round(minutes[i][j]));
      km[i][j] = round(km[i][j], 2);
    }
  }
  // Identical coordinates (different ids) stay at 0 minutes.
  const keys = points.map(pointKey);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (keys[i] === keys[j]) {
        minutes[i][j] = 0;
        km[i][j] = 0;
      }
    }
  }
  return { minutes, km, source: combineSource(stats) };
}

function fill(minutes, km, n, pick) {
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      [minutes[i][j], km[i][j]] = pick(i, j);
    }
  }
}

// Last resort: whole matrix from the legacy straight-line formulas.
function estimateOnly(points, mode) {
  const kind = mode === "transit" ? "subway" : mode;
  const n = points.length;
  const minutes = Array.from({ length: n }, () => Array(n).fill(0));
  const km = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const leg = getTravelLeg(points[i], points[j], kind);
      minutes[i][j] = leg.minutes;
      km[i][j] = leg.distanceKm;
    }
  }
  return { minutes, km, source: "estimate" };
}
