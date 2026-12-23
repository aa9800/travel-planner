import { useEffect, useState } from "react";
import type { TravelRegion } from "@travel/shared";
import { useT } from "@/i18n/LanguageProvider";
import { fetchPlaceSuggestionsByRegion } from "./mapProvider";
import type { PlaceSuggestion } from "./mapTypes";
import { isBroadRegionQuery } from "./setupStopForm.ts";
import type { TripLocationPoint } from "./tripsApi";
import { getMapProvider } from "./travelRegion";

function shouldShowBroadRegionHint(region: TravelRegion, query: string) {
  return getMapProvider(region) === "kakao" && isBroadRegionQuery(query);
}

/**
 * Debounced place suggestions for the setup search box (Kakao in Korea, Google elsewhere). `name`
 * is the typed query; pass "" once a place is picked, so its name is not searched again.
 * `hintBroadRegions` answers a bare city name with a hint instead of a search.
 */
export function usePlaceSuggestions(
  name: string,
  region: TravelRegion,
  center: TripLocationPoint | null,
  setError: (message: string) => void,
  { hintBroadRegions = true } = {},
) {
  const t = useT();
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [emptyQuery, setEmptyQuery] = useState("");

  useEffect(() => {
    let isMounted = true;
    setEmptyQuery("");
    const query = name.trim();

    if (query.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    if (hintBroadRegions && shouldShowBroadRegionHint(region, query)) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      setSearching(true);

      try {
        const nextSuggestions = await fetchPlaceSuggestionsByRegion(region, query, { center });

        if (isMounted) {
          setSuggestions(nextSuggestions.slice(0, 8));
          setEmptyQuery(nextSuggestions.length === 0 ? query : "");
          setError("");
        }
      } catch (searchError) {
        if (isMounted) {
          setSuggestions([]);
          setError(searchError instanceof Error ? searchError.message : t("setup.searchError"));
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
  }, [name, center, region]);

  return {
    suggestions,
    searching,
    noResults: Boolean(emptyQuery) && emptyQuery === name.trim(),
    showBroadHint: hintBroadRegions && shouldShowBroadRegionHint(region, name),
    clearSuggestions: () => setSuggestions([]),
  };
}
