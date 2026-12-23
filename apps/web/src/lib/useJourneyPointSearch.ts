import { useEffect, useRef, useState } from "react";
import type { TravelRegion } from "@travel/shared";
import { useT } from "@/i18n/LanguageProvider";
import { fetchPlaceDetailsByRegion, fetchPlaceSuggestionsByRegion } from "./mapProvider";
import type { PlaceSuggestion } from "./mapTypes";
import type { TripLocationPoint } from "./tripsApi";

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
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [emptyQuery, setEmptyQuery] = useState("");
  const selection = useRef(0);

  useEffect(() => {
    let isMounted = true;

    if (!field) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const trimmed = query.trim();

    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      setSearching(true);

      try {
        const nextSuggestions = await fetchPlaceSuggestionsByRegion(region, trimmed);

        if (isMounted) {
          setSuggestions(nextSuggestions.slice(0, 6));
          setEmptyQuery(nextSuggestions.length === 0 ? trimmed : "");
          setError("");
        }
      } catch (searchError) {
        if (isMounted) {
          setSuggestions([]);
          setError(
            searchError instanceof Error ? searchError.message : t("setup.startSearchError"),
          );
        }
      } finally {
        if (isMounted) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      isMounted = false;
      window.clearTimeout(timeoutId);
    };
  }, [field, query, region]);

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
      setSuggestions([]);
      setError("");
    } catch (selectError) {
      if (current !== selection.current) return;
      setError(selectError instanceof Error ? selectError.message : t("setup.selectStartError"));
    }
  }

  return {
    field,
    query,
    suggestions,
    searching,
    noResults: Boolean(emptyQuery) && emptyQuery === query.trim(),
    setField,
    /** Shows a start point that was loaded, not typed. */
    showPoint: (name: string) => {
      selection.current += 1;
      setField(null);
      setQuery(name);
    },
    clearSuggestions: () => setSuggestions([]),
    handleInput,
    handleSelect,
  };
}
