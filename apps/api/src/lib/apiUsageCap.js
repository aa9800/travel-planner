import { env } from "../config/env.js";
import { connectRedis } from "../database/redis.js";

// Daily caps keep paid external API usage strictly inside monthly free tiers.
// Hard ceiling for every service is floor(monthlyFreeLimit / 31), so environment
// overrides can only lower the cap and never raise it above the safe daily share.
export const API_USAGE_CAP_SPECS = Object.freeze({
  places: Object.freeze({
    monthlyFreeLimit: 5000,
    defaultDailyCap: 150,
    envVar: "API_DAILY_CAP_PLACES",
  }),
  geocoding: Object.freeze({
    monthlyFreeLimit: 10000,
    defaultDailyCap: 300,
    envVar: "API_DAILY_CAP_GEOCODING",
  }),
  routes: Object.freeze({
    monthlyFreeLimit: 5000,
    defaultDailyCap: 150,
    envVar: "API_DAILY_CAP_ROUTES",
  }),
  gemini: Object.freeze({
    monthlyFreeLimit: 6200,
    defaultDailyCap: 200,
    envVar: "API_DAILY_CAP_GEMINI",
  }),
});

// 48h TTL ensures a Pacific-date key never expires before the next Pacific midnight
// (including 25h DST fall-back days) while cleaning up old keys automatically.
const REDIS_KEY_TTL_SECONDS = 48 * 60 * 60;

const pacificDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getPacificDateKey(date = new Date()) {
  const parts = pacificDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function getDailyCap(service, rawValue = env.apiDailyCap?.[service]) {
  const spec = API_USAGE_CAP_SPECS[service];

  if (!spec) {
    throw new Error(`Unknown API usage cap service: ${service}`);
  }

  const ceiling = Math.floor(spec.monthlyFreeLimit / 31);
  const defaultCap = Math.min(spec.defaultDailyCap, ceiling);

  if (rawValue === undefined || rawValue === null) {
    return defaultCap;
  }

  if (typeof rawValue === "string" && !rawValue.trim()) {
    return defaultCap;
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    return defaultCap;
  }

  return Math.max(0, Math.min(Math.floor(parsed), ceiling));
}

export function createApiUsageCap(options = {}) {
  const now = options.now ?? (() => new Date());
  const getCap = options.getCap ?? ((service) => getDailyCap(service));
  const isRedisEnabled = options.isRedisEnabled ?? (() => Boolean(env.redis.configured));
  const getRedisClient = options.getRedisClient ?? connectRedis;

  // In-memory fallback counter used when REDIS_URL is not configured (or Redis is unreachable).
  // Limitation: process memory counters reset to 0 whenever the API server restarts,
  // so production deployments should configure REDIS_URL to persist daily counts across restarts.
  const memoryCounts = new Map();

  function pruneOldMemoryKeys(currentDateKey) {
    for (const key of memoryCounts.keys()) {
      if (!key.endsWith(`:${currentDateKey}`)) {
        memoryCounts.delete(key);
      }
    }
  }

  function consumeInMemory(service, dateKey, limit) {
    pruneOldMemoryKeys(dateKey);
    const key = `${service}:${dateKey}`;
    const current = memoryCounts.get(key) ?? 0;

    if (current >= limit) {
      return {
        allowed: false,
        count: current,
        limit,
        dateKey,
        backend: "memory",
      };
    }

    const next = current + 1;
    memoryCounts.set(key, next);
    return {
      allowed: true,
      count: next,
      limit,
      dateKey,
      backend: "memory",
    };
  }

  return {
    async consume(service) {
      const limit = getCap(service);
      const dateKey = getPacificDateKey(now());

      if (limit <= 0) {
        return {
          allowed: false,
          count: 0,
          limit: 0,
          dateKey,
          backend: isRedisEnabled() ? "redis" : "memory",
        };
      }

      if (isRedisEnabled()) {
        try {
          const client = await getRedisClient();
          const key = `api_usage_cap:${service}:${dateKey}`;
          const count = Number(await client.incr(key));
          if (count === 1) {
            await client.expire(key, REDIS_KEY_TTL_SECONDS);
          }
          return {
            allowed: count <= limit,
            count,
            limit,
            dateKey,
            backend: "redis",
          };
        } catch (error) {
          console.warn("[api-usage-cap] Redis unavailable, falling back to process memory", {
            service,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return consumeInMemory(service, dateKey, limit);
    },

    reset() {
      memoryCounts.clear();
    },
  };
}

const defaultApiUsageCap = createApiUsageCap();

export async function consumeApiDailyQuota(service) {
  const result = await defaultApiUsageCap.consume(service);
  if (!result.allowed) {
    console.warn("[api-usage-cap] daily cap reached; skipping external call", {
      service,
      limit: result.limit,
      dateKey: result.dateKey,
      backend: result.backend,
    });
  }
  return result;
}

export function resetApiUsageCapState() {
  defaultApiUsageCap.reset();
}
