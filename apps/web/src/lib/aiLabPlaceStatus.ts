import type { AiLabExtraction, AiLabPlace } from "./contentApi";

export function isExtractedPlaceVerified(
  place: Pick<AiLabPlace, "placeId" | "lat" | "lng" | "locationStatus" | "locationVerified">,
) {
  if (place.locationVerified === false || place.locationStatus === "unverified") {
    return false;
  }
  if (!place.placeId) {
    return false;
  }
  if (
    place.lat === null ||
    place.lng === null ||
    !Number.isFinite(Number(place.lat)) ||
    !Number.isFinite(Number(place.lng))
  ) {
    return false;
  }
  return !(Number(place.lat) === 0 && Number(place.lng) === 0);
}

export function getExtractionFeedbackTone(
  places: Array<Pick<AiLabPlace, "placeId" | "lat" | "lng" | "locationStatus" | "locationVerified">>,
): "success" | "warn" {
  if (places.length > 0 && places.every((place) => !isExtractedPlaceVerified(place))) {
    return "warn";
  }
  return "success";
}

export function resolveExtractionFeedbackTone(
  extraction: Pick<AiLabExtraction, "places"> | null | undefined,
  overviewExtractions: Array<Pick<AiLabExtraction, "places">>,
): "success" | "warn" {
  const targetPlaces = extraction?.places ?? overviewExtractions[0]?.places ?? [];
  return getExtractionFeedbackTone(targetPlaces);
}

/**
 * Keeps unverified candidates from the current client view when refreshing overview
 * from the server (e.g. after saving a verified place from the same extraction).
 */
export function preserveUnverifiedPlaces(
  prevExtractions: AiLabExtraction[],
  nextExtractions: AiLabExtraction[],
): AiLabExtraction[] {
  const prevById = new Map(prevExtractions.map((item) => [item.id, item]));

  return nextExtractions.map((extraction) => {
    const prev = prevById.get(extraction.id);
    if (!prev) {
      return extraction;
    }

    const existingIds = new Set(extraction.places.map((place) => String(place.id)));
    const unverifiedExtras = prev.places.filter(
      (place) => !isExtractedPlaceVerified(place) && !existingIds.has(String(place.id)),
    );

    if (unverifiedExtras.length === 0) {
      return extraction;
    }

    return {
      ...extraction,
      places: [...extraction.places, ...unverifiedExtras],
    };
  });
}
