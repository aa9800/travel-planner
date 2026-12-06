import { getDbPool } from "../../database/mysql.js";
import { toSafeHttpUrl } from "../../lib/safeUrl.js";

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

function normalizeProvider(value) {
  if (value === "kakao" || value === "google" || value === "internal") {
    return value;
  }

  return "internal";
}

function buildFallbackProviderUrl(place) {
  if (place.provider === "google" && place.provider_place_id) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      place.name,
    )}&query_place_id=${encodeURIComponent(place.provider_place_id)}`;
  }

  return "";
}

// A place is public when a published community route uses it; the viewer owns it when one of
// their trips uses it or they saved it.
export async function getPlaceAccess(placeId, viewerUserId) {
  const db = getDbPool();
  const id = Number(placeId);
  const userId = viewerUserId ?? null;
  const [rows] = await db.execute(
    `
      SELECT
        EXISTS (
          SELECT 1
          FROM trip_stops ts
          INNER JOIN trip_days td ON td.id = ts.trip_day_id
          INNER JOIN community_routes cr ON cr.trip_id = td.trip_id
          WHERE ts.place_id = ? AND cr.status = 'published'
        ) AS linked_to_public_route,
        (
          EXISTS (
            SELECT 1
            FROM trip_stops ts
            INNER JOIN trip_days td ON td.id = ts.trip_day_id
            INNER JOIN trips t ON t.id = td.trip_id
            WHERE ts.place_id = ? AND t.user_id = ?
          )
          OR EXISTS (
            SELECT 1
            FROM favorites f
            WHERE f.place_id = ? AND f.user_id = ?
          )
        ) AS owned_by_viewer
    `,
    [id, id, userId, id, userId],
  );

  return {
    linkedToPublicRoute: Boolean(Number(rows[0]?.linked_to_public_route ?? 0)),
    ownedByViewer: Boolean(Number(rows[0]?.owned_by_viewer ?? 0)),
  };
}

export async function getPlaceDetail(placeId) {
  const db = getDbPool();
  const query = `
    SELECT
      id,
      name,
      category,
      category_key,
      address,
      lat,
      lng,
      region,
      provider,
      provider_place_id,
      phone,
      website_url,
      provider_url,
      opening_hours_json,
      source_type,
      last_synced_at
    FROM places
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await db.execute(query, [Number(placeId)]);
  let place = rows[0];

  if (!place && typeof placeId === "string" && placeId.trim()) {
    const [providerRows] = await db.execute(
      `
        SELECT
          id,
          name,
          category,
          category_key,
          address,
          lat,
          lng,
          region,
          provider,
          provider_place_id,
          phone,
          website_url,
          provider_url,
          opening_hours_json,
          source_type,
          last_synced_at
        FROM places
        WHERE provider_place_id = ?
        ORDER BY last_synced_at DESC, updated_at DESC, id DESC
        LIMIT 1
      `,
      [placeId.trim()],
    );
    place = providerRows[0];
  }

  if (!place) {
    return null;
  }

  return {
    id: String(place.id),
    name: place.name,
    category: place.category,
    categoryKey: place.category_key,
    address: place.address ?? "",
    lat: Number(place.lat),
    lng: Number(place.lng),
    region: place.region ?? "",
    provider: normalizeProvider(place.provider),
    providerPlaceId: place.provider_place_id ?? "",
    phone: place.phone ?? "",
    websiteUrl: toSafeHttpUrl(place.website_url) ?? "",
    providerUrl: toSafeHttpUrl(place.provider_url) ?? buildFallbackProviderUrl(place),
    openingHours: parseJsonValue(place.opening_hours_json, []),
    sourceType: place.source_type ?? "internal",
    lastSyncedAt: place.last_synced_at,
  };
}
