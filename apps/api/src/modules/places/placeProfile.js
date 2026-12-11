// Place profiles for the itinerary scheduler (contract 2026-12-11, section 1). Tables come from
// migration 016 and are filled by tools/places/build-profiles.mjs.

const MEAL_FITS = ["breakfast", "brunch", "lunch", "dinner", "bar", "dessert"];

function parseMealFit(value) {
  if (!value) {
    return [];
  }

  const items = value instanceof Set ? [...value] : String(value).split(",");
  return MEAL_FITS.filter((meal) => items.includes(meal));
}

function toPlaceIdStrings(placeIds) {
  const ids = new Set();

  for (const placeId of placeIds ?? []) {
    const text = String(placeId ?? "").trim();

    if (/^[1-9]\d*$/.test(text)) {
      ids.add(text);
    }
  }

  return [...ids];
}

// Returns Map<placeIdString, PlaceProfile> for every given id that exists in places. A place
// without a profile row gets empty defaults; opening hours are listed only when hoursKnown.
export async function loadPlaceProfiles(connection, placeIds) {
  const ids = toPlaceIdStrings(placeIds);
  const profiles = new Map();

  if (ids.length === 0) {
    return profiles;
  }

  const [rows] = await connection.query(
    `
      SELECT
        p.id,
        p.category_key,
        pp.cuisine,
        pp.meal_fit,
        pp.typical_stay_minutes,
        pp.hours_known
      FROM places p
      LEFT JOIN place_profiles pp ON pp.place_id = p.id
      WHERE p.id IN (?)
    `,
    [ids],
  );

  for (const row of rows) {
    profiles.set(String(row.id), {
      placeId: String(row.id),
      categoryKey: row.category_key,
      cuisine: row.cuisine ?? null,
      mealFit: parseMealFit(row.meal_fit),
      typicalStayMinutes: row.typical_stay_minutes === null || row.typical_stay_minutes === undefined
        ? null
        : Number(row.typical_stay_minutes),
      hoursKnown: Number(row.hours_known ?? 0) === 1,
      openingHours: [],
    });
  }

  const knownIds = [...profiles.values()].filter((profile) => profile.hoursKnown).map((profile) => profile.placeId);

  if (knownIds.length === 0) {
    return profiles;
  }

  const [hourRows] = await connection.query(
    `
      SELECT place_id, weekday, open_minute, close_minute
      FROM place_opening_hours
      WHERE place_id IN (?)
      ORDER BY place_id, weekday, open_minute
    `,
    [knownIds],
  );

  for (const row of hourRows) {
    profiles.get(String(row.place_id))?.openingHours.push({
      weekday: Number(row.weekday),
      open: Number(row.open_minute),
      close: Number(row.close_minute),
    });
  }

  return profiles;
}
