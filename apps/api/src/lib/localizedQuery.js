const LOCALIZED_SUPPORT_TTL_MS = 60_000;
const executorSupportCache = new WeakMap();

export const LOCALIZED_FEATURES = Object.freeze({
  CONTENT_014: "content_014",
  USERS_NICKNAME_EN: "users.nickname_en",
  ROUTE_TAGS_TAG_NAME_EN: "route_tags.tag_name_en",
});

const FEATURE_PATTERNS = [
  {
    key: LOCALIZED_FEATURES.CONTENT_014,
    regex: /\b(?:title_en|description_en|destination_en)\b/i,
  },
  {
    key: LOCALIZED_FEATURES.USERS_NICKNAME_EN,
    regex: /\bnickname_en\b/i,
  },
  {
    key: LOCALIZED_FEATURES.ROUTE_TAGS_TAG_NAME_EN,
    regex: /\btag_name_en\b/i,
  },
];

const FEATURES_015 = new Set([
  LOCALIZED_FEATURES.USERS_NICKNAME_EN,
  LOCALIZED_FEATURES.ROUTE_TAGS_TAG_NAME_EN,
]);

/**
 * Returns true when MySQL rejects a query because a *_en localization column
 * from migration 014 or 015 does not exist yet on an older database volume.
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

function detectFeaturesInSql(sql) {
  return FEATURE_PATTERNS.filter(({ regex }) => regex.test(sql)).map(({ key }) => key);
}

function detectFeatureFromError(error) {
  const message = String(error?.message ?? error?.sqlMessage ?? "");
  const matched = FEATURE_PATTERNS.find(({ regex }) => regex.test(message));
  return matched ? matched.key : null;
}

function isFeatureUnsupported(executeFn, featureKey, now) {
  if (!executeFn) {
    return false;
  }
  const map = executorSupportCache.get(executeFn);
  const entry = map?.get(featureKey);
  return Boolean(entry && entry.supported === false && entry.expiresAt > now);
}

function markFeaturesUnsupported(executeFn, featureKeys, now) {
  if (!executeFn || featureKeys.length === 0) {
    return;
  }
  let map = executorSupportCache.get(executeFn);
  if (!map) {
    map = new Map();
    executorSupportCache.set(executeFn, map);
  }
  for (const key of featureKeys) {
    map.set(key, {
      supported: false,
      expiresAt: now + LOCALIZED_SUPPORT_TTL_MS,
    });
  }
}

function toFeatureFlags(featureSet) {
  return {
    content014: featureSet.has(LOCALIZED_FEATURES.CONTENT_014),
    userNicknameEn: featureSet.has(LOCALIZED_FEATURES.USERS_NICKNAME_EN),
    routeTagNameEn: featureSet.has(LOCALIZED_FEATURES.ROUTE_TAGS_TAG_NAME_EN),
  };
}

function buildFallbackStages(usedFeatures) {
  const stages = [];
  if (usedFeatures.length > 0) {
    stages.push(usedFeatures);
  }

  const has014 = usedFeatures.includes(LOCALIZED_FEATURES.CONTENT_014);
  const has015 = usedFeatures.some((key) => FEATURES_015.has(key));
  if (has014 && has015) {
    stages.push([LOCALIZED_FEATURES.CONTENT_014]);
  }

  stages.push([]);
  return stages;
}

/**
 * Runs a localized query built from a single template function and falls back
 * progressively (014+015 -> 014 only -> base), caching unsupported column
 * groups per feature key rather than per SQL string.
 */
export async function executeLocalizedQuery(executor, buildSql, params = []) {
  const executeFn = typeof executor?.execute === "function" ? executor.execute : null;
  const fullSql = buildSql({
    content014: true,
    userNicknameEn: true,
    routeTagNameEn: true,
  });
  const usedFeatures = detectFeaturesInSql(fullSql);
  const stages = buildFallbackStages(usedFeatures);

  for (let index = 0; index < stages.length; index += 1) {
    const stageFeatures = stages[index];
    const now = Date.now();

    if (stageFeatures.some((key) => isFeatureUnsupported(executeFn, key, now))) {
      continue;
    }

    const sql =
      stageFeatures.length === usedFeatures.length && index === 0
        ? fullSql
        : buildSql(toFeatureFlags(new Set(stageFeatures)));

    try {
      return await executor.execute(sql, params);
    } catch (error) {
      if (stageFeatures.length === 0 || !isUnknownLocalizedColumnError(error)) {
        throw error;
      }

      const matchedFeature = detectFeatureFromError(error);
      if (matchedFeature && stageFeatures.includes(matchedFeature)) {
        markFeaturesUnsupported(executeFn, [matchedFeature], Date.now());
      } else {
        const active015 = stageFeatures.filter((key) => FEATURES_015.has(key));
        markFeaturesUnsupported(
          executeFn,
          active015.length > 0 ? active015 : stageFeatures,
          Date.now(),
        );
      }
    }
  }

  return executor.execute(buildSql(toFeatureFlags(new Set())), params);
}
