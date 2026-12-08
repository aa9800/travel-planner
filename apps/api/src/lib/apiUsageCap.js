import { env } from "../config/env.js";
import { connectRedis } from "../database/redis.js";

// Daily caps keep paid external API usage strictly inside monthly free tiers.
// Hard ceiling for every service is floor(monthlyFreeLimit / 31), so environment
// overrides can only lower the cap and never raise it above the safe daily share.
export const API_USAGE_CAP_SPECS = Object.freeze({
  places: Object.freeze({
    monthlyFreeLimit: 5000,
    defaultDailyCap: 150,
  }),
  geocoding: Object.freeze({
    monthlyFreeLimit: 10000,
    defaultDailyCap: 300,
  }),
  routes: Object.freeze({
    monthlyFreeLimit: 5000,
    defaultDailyCap: 150,
  }),
  gemini: Object.freeze({
    monthlyFreeLimit: 6200,
    defaultDailyCap: 200,
  }),
});

// 48h TTL ensures a Pacific-date key never expires before the next Pacific midnight
// (including 25h DST fall-back days) while cleaning up old keys automatically.
const REDIS_KEY_TTL_SECONDS = 48 * 60 * 60;
const DEFAULT_REDIS_TIMEOUT_MS = 500;

// Atomically check cap, increment only when below limit, and ensure a 48h TTL
// (also repairing any pre-existing key missing a TTL).
const REDIS_CONSUME_LUA = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local current = tonumber(redis.call("GET", key) or "0")
if current >= limit then
  if current > 0 and redis.call("TTL", key) < 0 then
    redis.call("EXPIRE", key, ttl)
  end
  return {0, current}
end
local nextVal = redis.call("INCR", key)
if redis.call("TTL", key) < 0 then
  redis.call("EXPIRE", key, ttl)
end
return {1, nextVal}
`.trim();

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Redis cap check timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref?.();
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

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
  const redisTimeoutMs = options.redisTimeoutMs ?? DEFAULT_REDIS_TIMEOUT_MS;

  // In-memory fallback counter used when REDIS_URL is not configured (or Redis is unreachable).
  // Limitation: process memory counters reset to 0 whenever the API server restarts,
  // so production deployments should configure REDIS_URL to persist daily counts across restarts.
  const memoryCounts = new Map();

  function pruneOldMemoryKeys(currentDateKey) {
    for (const key of memoryCounts.keys()) {
      const separatorIndex = key.lastIndexOf(":");
      const keyDate = separatorIndex >= 0 ? key.slice(separatorIndex + 1) : "";
      if (keyDate < currentDateKey) {
        memoryCounts.delete(key);
      }
    }
  }

  function recordMemoryHighWaterMark(service, dateKey, count) {
    pruneOldMemoryKeys(dateKey);
    const key = `${service}:${dateKey}`;
    const current = memoryCounts.get(key) ?? 0;
    memoryCounts.set(key, Math.max(current, count));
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
          const key = `api_usage_cap:${service}:${dateKey}`;
          const rawReply = await withTimeout(
            (async () => {
              const client = await getRedisClient();
              return client.eval(REDIS_CONSUME_LUA, {
                keys: [key],
                arguments: [String(limit), String(REDIS_KEY_TTL_SECONDS)],
              });
            })(),
            redisTimeoutMs,
          );

          if (!Array.isArray(rawReply) || rawReply.length < 2) {
            throw new Error("Unexpected Redis EVAL reply for API usage cap");
          }

          const allowed = Number(rawReply[0]) === 1;
          const count = Number(rawReply[1]);
          if (!Number.isFinite(count)) {
            throw new Error("Non-numeric Redis EVAL count for API usage cap");
          }

          recordMemoryHighWaterMark(service, dateKey, count);

          return {
            allowed,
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
          const fallbackDateKey = getPacificDateKey(now());
          return consumeInMemory(service, fallbackDateKey, limit);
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
