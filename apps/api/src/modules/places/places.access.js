// places has no owner or visibility column. Rows a user typed in (source_type 'user', created
// per trip stop) can hold private addresses and phones; every other source (seed, ai-lab, ...)
// is shared provider data that any visitor may see.
export function isPrivatePlace(place) {
  return place.sourceType === "user";
}

// access: { linkedToPublicRoute, ownedByViewer } from getPlaceAccess.
export function canViewPlace(place, access) {
  if (!isPrivatePlace(place)) {
    return true;
  }

  return Boolean(access?.linkedToPublicRoute || access?.ownedByViewer);
}
