import { getLanguage, translate } from "@/i18n/LanguageProvider";
import type { TravelRegion } from "@travel/shared";
import type {
  PlaceDetails,
  PlaceSuggestion,
  SuggestionSearchOptions,
} from "./mapTypes";
import { inferPlaceCategory } from "./placeCategories";

declare global {
  interface Window {
    google: any;
    __tripflowGoogleMapsReady?: () => void;
  }
}

const MAP_LOAD_TIMEOUT_MS = 12_000;
// Google calls this global once the API is usable. The script's own "load" event comes earlier,
// before importLibrary exists.
const READY_CALLBACK = "__tripflowGoogleMapsReady";
const PLACE_FIELDS = ["id", "displayName", "formattedAddress", "location", "types"];
const PLACE_DETAIL_FIELDS = [
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteURI",
  "regularOpeningHours",
];
let googleMapsPromise: Promise<any> | null = null;
let googleMapsLoadAttemptId = 0;
let autocompleteSessionToken: any | null = null;
const placeDetailsCache = new Map<string, PlaceDetails>();

/** Names and addresses come in the page's language, so a lookup is kept per language. */
function detailsKey(placeId: string, language: string) {
  return `${language}:${placeId}`;
}

function errorStatus(error: any) {
  return String(error?.code ?? error?.name ?? "UNKNOWN");
}

function getApiKey() {
  return import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
}

function getGoogleRegionHints(region: TravelRegion | undefined) {
  switch (region) {
    case "japan":
      return {
        region: "jp",
        includedRegionCodes: ["jp"],
      };
    case "southeast_asia":
      return {
        region: "sg",
        includedRegionCodes: ["th", "vn", "sg", "my", "id", "ph"],
      };
    case "europe":
      return {
        region: "gb",
        includedRegionCodes: ["gb", "fr", "it", "es", "de", "nl", "pt"],
      };
    case "america":
      return {
        region: "us",
        includedRegionCodes: ["us", "ca", "mx"],
      };
    case "greater_china":
      return {
        region: "cn",
        includedRegionCodes: ["cn", "hk", "mo", "tw"],
      };
    case "oceania":
      return {
        region: "au",
        includedRegionCodes: ["au", "nz"],
      };
    default:
      return {
        region: "us",
        includedRegionCodes: undefined,
      };
  }
}

function scoreSuggestion(suggestion: PlaceSuggestion, query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTitle = suggestion.title.trim().toLowerCase();
  const normalizedSubtitle = suggestion.subtitle.trim().toLowerCase();
  const normalizedDescription = suggestion.description.trim().toLowerCase();
  const compactQuery = normalizedQuery.replace(/\s+/g, "");
  const compactTitle = normalizedTitle.replace(/\s+/g, "");

  let score = 0;

  if (normalizedTitle === normalizedQuery || compactTitle === compactQuery) {
    score += 320;
  } else if (normalizedTitle.startsWith(normalizedQuery)) {
    score += 150;
  } else if (normalizedTitle.includes(normalizedQuery)) {
    score += 90;
  } else if (normalizedSubtitle.includes(normalizedQuery)) {
    score += 48;
  } else if (normalizedDescription.includes(normalizedQuery)) {
    score += 30;
  }

  if (typeof suggestion.distanceMeters === "number") {
    if (suggestion.distanceMeters <= 1000) {
      score += 16;
    } else if (suggestion.distanceMeters <= 5000) {
      score += 10;
    } else if (suggestion.distanceMeters <= 15000) {
      score += 4;
    }
  }

  return score;
}

/** A `Place` of the Places API (New), kept for the details lookup and shaped as a suggestion. */
function normalizePlaceResult(place: any, language: string) {
  const lat = Number(place?.location?.lat());
  const lng = Number(place?.location?.lng());
  const placeId = String(place?.id ?? "");
  const name = place?.displayName ?? "";
  const address = place?.formattedAddress ?? "";
  const categoryKey = inferPlaceCategory({
    provider: "google",
    types: place?.types,
    title: name,
    description: [place?.types?.join(" "), address].filter(Boolean).join(" "),
  });

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    placeDetailsCache.set(detailsKey(placeId, language), {
      placeId,
      provider: "google",
      providerPlaceId: placeId,
      name,
      address,
      lat,
      lng,
      phone: place.nationalPhoneNumber ?? place.internationalPhoneNumber ?? undefined,
      websiteUrl: place.websiteURI ?? undefined,
      providerUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name || address)}&query_place_id=${encodeURIComponent(placeId)}`,
      openingHours: place.regularOpeningHours?.weekdayDescriptions ?? undefined,
      categoryKey,
      rawPayload: place.toJSON(),
    });
  }

  return {
    placeId,
    title: name,
    subtitle: address,
    description: [place?.types?.join(", "), address].filter(Boolean).join(" · "),
    categoryKey,
  } as PlaceSuggestion;
}

function hasGooglePlacesReady(places: any) {
  if (!places || typeof places !== "object") {
    return false;
  }

  return typeof places.Place === "function";
}

function isGoogleMapsReady(googleObj: any = window.google) {
  return Boolean(
    typeof googleObj?.maps?.Map === "function" &&
      typeof googleObj?.maps?.LatLng === "function" &&
      hasGooglePlacesReady(googleObj?.maps?.places),
  );
}

export function loadGoogleMaps() {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error(translate("map.google.browserOnly")),
    );
  }

  if (isGoogleMapsReady()) {
    return Promise.resolve(window.google);
  }

  if (googleMapsPromise) {
    return googleMapsPromise;
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return Promise.reject(new Error(translate("map.google.noKey")));
  }

  const attemptId = ++googleMapsLoadAttemptId;
  let startLoading!: () => void;
  const pending = new Promise<any>((resolve, reject) => {
    startLoading = () => {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[data-google-maps-loader="true"]',
      );
      const script = existingScript ?? document.createElement("script");
      let settled = false;
      let timeoutId: number | null = null;

      const isActiveAttempt = () =>
        !settled &&
        attemptId === googleMapsLoadAttemptId &&
        googleMapsPromise === pending;

      const cleanup = () => {
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        script.removeEventListener("error", onError);
      };

      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (attemptId === googleMapsLoadAttemptId && googleMapsPromise === pending) {
          googleMapsPromise = null;
        }
        script.remove();
        reject(new Error(message));
      };

      const onError = () => {
        fail(translate("map.google.script"));
      };

      const onReady = async () => {
        if (!isActiveAttempt()) {
          return;
        }

        const googleInstance = window.google;
        const mapsNamespace = googleInstance?.maps;
        if (!mapsNamespace) {
          fail(translate("map.google.script"));
          return;
        }

        try {
          if (typeof mapsNamespace.importLibrary === "function") {
            if (typeof mapsNamespace.Map !== "function") {
              const mapsLibrary = await mapsNamespace.importLibrary("maps");
              if (
                !isActiveAttempt() ||
                window.google !== googleInstance ||
                window.google?.maps !== mapsNamespace
              ) {
                return;
              }
              if (
                typeof mapsNamespace.Map !== "function" &&
                typeof mapsLibrary?.Map === "function"
              ) {
                mapsNamespace.Map = mapsLibrary.Map;
              }
            }

            if (typeof mapsNamespace.LatLng !== "function") {
              const coreLibrary = await mapsNamespace.importLibrary("core");
              if (
                !isActiveAttempt() ||
                window.google !== googleInstance ||
                window.google?.maps !== mapsNamespace
              ) {
                return;
              }
              if (
                typeof mapsNamespace.LatLng !== "function" &&
                typeof coreLibrary?.LatLng === "function"
              ) {
                mapsNamespace.LatLng = coreLibrary.LatLng;
              }
            }

            if (!hasGooglePlacesReady(mapsNamespace.places)) {
              const placesLibrary = await mapsNamespace.importLibrary("places");
              if (
                !isActiveAttempt() ||
                window.google !== googleInstance ||
                window.google?.maps !== mapsNamespace
              ) {
                return;
              }
              if (
                !hasGooglePlacesReady(mapsNamespace.places) &&
                hasGooglePlacesReady(placesLibrary)
              ) {
                mapsNamespace.places = mapsNamespace.places
                  ? { ...mapsNamespace.places, ...placesLibrary }
                  : placesLibrary;
              }
            }
          }

          if (
            !isActiveAttempt() ||
            window.google !== googleInstance ||
            window.google?.maps !== mapsNamespace
          ) {
            return;
          }

          if (!isGoogleMapsReady(googleInstance)) {
            fail(translate("map.google.script"));
            return;
          }

          settled = true;
          cleanup();
          resolve(googleInstance);
        } catch {
          fail(translate("map.google.script"));
        }
      };

      timeoutId = window.setTimeout(() => {
        fail(translate("map.google.timeout"));
      }, MAP_LOAD_TIMEOUT_MS);

      window[READY_CALLBACK] = () => void onReady();

      if (existingScript) {
        if (window.google?.maps?.importLibrary) {
          void onReady();
          return;
        }

        existingScript.addEventListener("error", onError, { once: true });
        return;
      }

      script.src =
        `https://maps.googleapis.com/maps/api/js?key=${apiKey}` +
        `&libraries=places&loading=async&v=weekly&callback=${READY_CALLBACK}`;
      script.async = true;
      script.defer = true;
      script.dataset.googleMapsLoader = "true";
      script.addEventListener("error", onError, { once: true });
      document.head.appendChild(script);
    };
  });

  googleMapsPromise = pending;
  startLoading();
  return pending;
}

async function fetchAutocompleteSuggestions(
  region: TravelRegion | undefined,
  input: string,
  options: SuggestionSearchOptions,
) {
  const google = await loadGoogleMaps();
  const { AutocompleteSuggestion, AutocompleteSessionToken } =
    await google.maps.importLibrary("places");
  const { region: regionCode, includedRegionCodes } =
    getGoogleRegionHints(region);

  if (!autocompleteSessionToken) {
    autocompleteSessionToken = new AutocompleteSessionToken();
  }

  const request: Record<string, unknown> = {
    input,
    inputOffset: Math.max(0, input.length - 1),
    language: getLanguage(),
    region: regionCode,
    sessionToken: autocompleteSessionToken,
  };

  if (includedRegionCodes?.length) {
    request.includedRegionCodes = includedRegionCodes;
  }

  if (
    options.center &&
    typeof options.center.lat === "number" &&
    typeof options.center.lng === "number" &&
    !Number.isNaN(options.center.lat) &&
    !Number.isNaN(options.center.lng)
  ) {
    request.origin = {
      lat: options.center.lat,
      lng: options.center.lng,
    };
    request.locationBias = {
      center: {
        lat: options.center.lat,
        lng: options.center.lng,
      },
      radius: Math.min(Math.max(options.radius ?? 15000, 1000), 50000),
    };
  }

  const { suggestions } =
    await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

  return (Array.isArray(suggestions) ? suggestions : [])
    .map((suggestion: any) => {
      const prediction = suggestion?.placePrediction;
      return {
        placeId: String(prediction?.placeId ?? ""),
        title: prediction?.mainText?.text ?? prediction?.text?.text ?? "",
        subtitle: prediction?.secondaryText?.text ?? "",
        description: prediction?.text?.text ?? "",
        categoryKey: inferPlaceCategory({ provider: 'google', title: prediction?.text?.text, description: prediction?.text?.text }),
        distanceMeters:
          typeof prediction?.distanceMeters === "number"
            ? prediction.distanceMeters
            : undefined,
      } satisfies PlaceSuggestion;
    })
    .filter((suggestion: PlaceSuggestion) => suggestion.placeId && suggestion.title);
}

async function fetchTextSearchFallback(
  region: TravelRegion | undefined,
  input: string,
  options: SuggestionSearchOptions,
) {
  const language = getLanguage();
  const google = await loadGoogleMaps();
  const { region: regionCode } = getGoogleRegionHints(region);
  const request: Record<string, unknown> = {
    textQuery: input,
    fields: PLACE_FIELDS,
    language,
    region: regionCode,
    maxResultCount: 8,
  };

  if (
    options.center &&
    typeof options.center.lat === "number" &&
    typeof options.center.lng === "number" &&
    !Number.isNaN(options.center.lat) &&
    !Number.isNaN(options.center.lng)
  ) {
    request.locationBias = {
      center: { lat: options.center.lat, lng: options.center.lng },
      radius: Math.min(Math.max(options.radius ?? 15000, 0), 50000),
    };
  }

  try {
    const { places } = await google.maps.places.Place.searchByText(request);
    return (places as any[]).map((place) => normalizePlaceResult(place, language));
  } catch (error) {
    throw new Error(translate("map.google.search", { status: errorStatus(error) }));
  }
}

export async function fetchPlaceSuggestions(
  region: TravelRegion | undefined,
  input: string,
  options: SuggestionSearchOptions = {},
) {
  const query = input.trim();

  if (query.length < 2) {
    return [] as PlaceSuggestion[];
  }

  let suggestions: PlaceSuggestion[] = await fetchAutocompleteSuggestions(region, query, options);

  if (suggestions.length === 0) {
    suggestions = await fetchTextSearchFallback(region, query, options);
  }

  return suggestions
    .sort((left, right) => scoreSuggestion(right, query) - scoreSuggestion(left, query))
    .slice(0, 8);
}

export async function fetchPlaceDetails(placeId: string) {
  // Fixed for the whole lookup: the page language can change while Google answers.
  const language = getLanguage();
  const cached = placeDetailsCache.get(detailsKey(placeId, language));

  if (cached) {
    autocompleteSessionToken = null;
    return cached;
  }

  const google = await loadGoogleMaps();
  const place = new google.maps.places.Place({ id: placeId, requestedLanguage: language });
  try {
    await place.fetchFields({ fields: [...PLACE_FIELDS, ...PLACE_DETAIL_FIELDS] });
  } catch (error) {
    throw new Error(translate("map.google.detail", { status: errorStatus(error) }));
  }

  const details = placeDetailsCache.get(detailsKey(normalizePlaceResult(place, language).placeId, language));
  if (!details) {
    throw new Error(translate("map.google.coords"));
  }

  autocompleteSessionToken = null;
  return details;
}

export type { PlaceDetails, PlaceSuggestion, SuggestionSearchOptions };
