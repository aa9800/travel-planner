// places has no owner or visibility column. Only shared reference data is public: seed rows
// (the schema default, migration 012) and places the AI lab resolved from providers ('ai-lab').
// Every other source type, including 'user' (typed in per trip stop, may hold private addresses
// and phones), empty or unknown values, is private.
export const PUBLIC_PLACE_SOURCE_TYPES = Object.freeze(["seed", "ai-lab"]);

export function isPrivatePlace(place) {
  return !PUBLIC_PLACE_SOURCE_TYPES.includes(place.sourceType);
}

// access: { linkedToPublicRoute, ownedByViewer } from getPlaceAccess.
export function canViewPlace(place, access) {
  if (!isPrivatePlace(place)) {
    return true;
  }

  return Boolean(access?.linkedToPublicRoute || access?.ownedByViewer);
}
