import { useRef, useState } from "react";
import type { TravelRegion } from "@travel/shared";
import { useT } from "@/i18n/LanguageProvider";
import { fetchPlaceDetailsByRegion } from "./mapProvider";
import type { PlaceSuggestion } from "./mapTypes";
import type { TripLocationPoint } from "./tripsApi";
import { usePlaceSuggestions } from "./usePlaceSuggestions";

export type JourneyPointField = "start";

/** The trip's start point search: query text, debounced suggestions and picking one. */
export function useJourneyPointSearch(
  region: TravelRegion,
  setStartPoint: (point: TripLocationPoint | null) => void,
  setError: (message: string) => void,
) {
  const t = useT();
  const [field, setField] = useState<JourneyPointField | null>(null);
  const [query, setQuery] = useState("");
  // A start point may be a whole city, so its name is searched as it is.
  const search = usePlaceSuggestions(field ? query : "", region, null, setError, { hintBroadRegions: false });
  const selection = useRef(0);

  function handleInput(nextField: JourneyPointField, value: string) {
    selection.current += 1;
    setError("");
    setField(nextField);
    setQuery(value);
    setStartPoint(null);
  }

  async function handleSelect(_field: JourneyPointField, suggestion: PlaceSuggestion) {
    const current = ++selection.current;
    try {
      const details = await fetchPlaceDetailsByRegion(region, suggestion.placeId);
      if (current !== selection.current) return;
      const nextPoint = {
        name: details.name || suggestion.title,
        address: details.address,
        lat: details.lat,
        lng: details.lng,
      };

      setStartPoint(nextPoint);
      setQuery(nextPoint.name);
      setField(null);
      setError("");
    } catch (selectError) {
      if (current !== selection.current) return;
      setError(selectError instanceof Error ? selectError.message : t("setup.selectStartError"));
    }
  }

  return {
    field,
    query,
    suggestions: search.suggestions.slice(0, 6),
    searching: search.searching,
    noResults: search.noResults,
    setField,
    /** Shows a start point that was loaded, not typed. */
    showPoint: (name: string) => {
      selection.current += 1;
      setField(null);
      setQuery(name);
    },
    clearSuggestions: search.clearSuggestions,
    handleInput,
    handleSelect,
  };
}
