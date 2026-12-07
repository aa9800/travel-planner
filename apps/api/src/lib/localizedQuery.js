const LOCALIZED_SUPPORT_TTL_MS = 60_000;
const executorSupportCache = new WeakMap();

/**
 * Returns true when MySQL rejects a query because a *_en localization column
 * from migration 014 does not exist yet on an older database volume.
 */
export function isUnknownLocalizedColumnError(error) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const message = String(error.message ?? error.sqlMessage ?? "");
  const isBadField =
    error.code === "ER_BAD_FIELD_ERROR" ||
    error.errno === 1054 ||
    /unknown column/i.test(message);

  return isBadField && /_en\b/i.test(message);
}

/**
 * Runs a query referencing optional *_en columns and transparently falls back
 * to the base-column SQL if the connected database lacks migration 014.
 */
export async function executeLocalizedQuery(executor, localizedSql, fallbackSql, params = []) {
  const executeFn = typeof executor?.execute === "function" ? executor.execute : null;
  const perQueryMap = executeFn ? executorSupportCache.get(executeFn) : null;
  const cached = perQueryMap?.get(localizedSql) ?? null;

  if (cached && cached.expiresAt > Date.now() && cached.supported === false) {
    return executor.execute(fallbackSql, params);
  }

  try {
    return await executor.execute(localizedSql, params);
  } catch (error) {
    if (!isUnknownLocalizedColumnError(error)) {
      throw error;
    }

    if (executeFn) {
      let map = executorSupportCache.get(executeFn);
      if (!map) {
        map = new Map();
        executorSupportCache.set(executeFn, map);
      }
      map.set(localizedSql, {
        supported: false,
        expiresAt: Date.now() + LOCALIZED_SUPPORT_TTL_MS,
      });
    }

    return executor.execute(fallbackSql, params);
  }
}
