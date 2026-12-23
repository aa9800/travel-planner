import { translate } from "@/i18n/LanguageProvider";
import type {
  PlaceDetails,
  PlaceSuggestion,
  SuggestionSearchOptions,
} from "./mapTypes";
import { inferPlaceCategory } from "./placeCategories";

declare global {
  interface Window {
    kakao: any;
  }
}

const MAP_LOAD_TIMEOUT_MS = 12_000;
let kakaoMapsPromise: Promise<any> | null = null;
let kakaoMapsLoadAttemptId = 0;
const placeDetailsCache = new Map<string, PlaceDetails>();

function getApiKey() {
  return import.meta.env.VITE_KAKAO_MAP_JS_KEY;
}

function normalizePlaceItem(item: any) {
  const placeId = String(item.id ?? `${item.place_name}:${item.x}:${item.y}`);
  const address = item.road_address_name || item.address_name || "";
  const categoryKey = inferPlaceCategory({
    provider: "kakao",
    categoryName: item.category_name,
    categoryGroupCode: item.category_group_code,
    title: item.place_name,
    description: item.category_name,
  });
  const details = {
    placeId,
    provider: "kakao",
    providerPlaceId: placeId,
    name: item.place_name ?? "",
    address,
    lat: Number(item.y),
    lng: Number(item.x),
    phone: item.phone || undefined,
    providerUrl: item.place_url || undefined,
    categoryKey,
    rawPayload: item ?? null,
  } satisfies PlaceDetails;

  placeDetailsCache.set(placeId, details);

  return {
    placeId,
    title: item.place_name ?? "",
    subtitle: address,
    description: [item.category_name, address].filter(Boolean).join(" · "),
    categoryGroupCode: item.category_group_code || undefined,
    categoryKey,
    distanceMeters:
      typeof item.distance === "string" || typeof item.distance === "number"
        ? Number(item.distance)
        : undefined,
  } satisfies PlaceSuggestion;
}

function scoreSuggestion(suggestion: PlaceSuggestion, query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTitle = suggestion.title.trim().toLowerCase();
  const normalizedDescription = suggestion.description.trim().toLowerCase();
  const childPlaceKeywords = [
    "제1여객터미널",
    "제2여객터미널",
    "제1터미널",
    "제2터미널",
    "터미널",
    "주차장",
    "출구",
    "입구",
    "게이트",
    "정류장",
    "매표소",
    "안내소",
    "라운지",
    "체크인",
  ];
  const isLikelyChildPlace = childPlaceKeywords.some((keyword) =>
    suggestion.title.includes(keyword),
  );

  let score = 0;

  if (normalizedTitle === normalizedQuery) {
    score += 300;
  } else if (normalizedTitle.startsWith(normalizedQuery)) {
    score += 120;
  } else if (normalizedTitle.includes(normalizedQuery)) {
    score += 80;
  } else if (normalizedDescription.includes(normalizedQuery)) {
    score += 30;
  }

  if (normalizedTitle.replace(/\s+/g, "") === normalizedQuery.replace(/\s+/g, "")) {
    score += 120;
  }

  if (isLikelyChildPlace && normalizedTitle !== normalizedQuery) {
    score -= 35;
  }

  if (typeof suggestion.distanceMeters === "number") {
    if (suggestion.distanceMeters <= 500) {
      score += 24;
    } else if (suggestion.distanceMeters <= 1500) {
      score += 16;
    } else if (suggestion.distanceMeters <= 3000) {
      score += 10;
    } else if (suggestion.distanceMeters <= 5000) {
      score += 4;
    }
  }

  return score;
}

function isKakaoMapsReady(kakaoObj: any = window.kakao) {
  return Boolean(
    typeof kakaoObj?.maps?.Map === "function" &&
      typeof kakaoObj?.maps?.LatLng === "function" &&
      typeof kakaoObj?.maps?.services?.Places === "function",
  );
}

export function loadKakaoMaps() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error(translate("map.kakao.browserOnly")));
  }

  if (isKakaoMapsReady()) {
    return Promise.resolve(window.kakao);
  }

  if (kakaoMapsPromise) {
    return kakaoMapsPromise;
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return Promise.reject(new Error(translate("map.kakao.noKey")));
  }

  const attemptId = ++kakaoMapsLoadAttemptId;
  let startLoading!: () => void;
  const pending = new Promise<any>((resolve, reject) => {
    startLoading = () => {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[data-kakao-maps-loader="true"]',
      );
      const script = existingScript ?? document.createElement("script");
      let settled = false;
      let timeoutId: number | null = null;

      const isActiveAttempt = () =>
        !settled &&
        attemptId === kakaoMapsLoadAttemptId &&
        kakaoMapsPromise === pending;

      const cleanup = () => {
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        script.removeEventListener("load", onReady);
        script.removeEventListener("error", onError);
      };

      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (attemptId === kakaoMapsLoadAttemptId && kakaoMapsPromise === pending) {
          kakaoMapsPromise = null;
        }
        script.remove();
        reject(new Error(message));
      };

      const onError = () => {
        fail(translate("map.kakao.script"));
      };

      const onReady = () => {
        if (!isActiveAttempt()) {
          return;
        }

        const kakaoInstance = window.kakao;
        if (typeof kakaoInstance?.maps?.load !== "function") {
          fail(translate("map.kakao.script"));
          return;
        }

        try {
          kakaoInstance.maps.load(() => {
            if (!isActiveAttempt() || window.kakao !== kakaoInstance) {
              return;
            }
            if (!isKakaoMapsReady(kakaoInstance)) {
              fail(translate("map.kakao.script"));
              return;
            }
            settled = true;
            cleanup();
            resolve(kakaoInstance);
          });
        } catch {
          fail(translate("map.kakao.script"));
        }
      };

      timeoutId = window.setTimeout(() => {
        fail(translate("map.kakao.timeout"));
      }, MAP_LOAD_TIMEOUT_MS);

      if (existingScript) {
        if (typeof window.kakao?.maps?.load === "function") {
          onReady();
          return;
        }

        existingScript.addEventListener("load", onReady, { once: true });
        existingScript.addEventListener("error", onError, { once: true });
        return;
      }

      script.src =
        `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${apiKey}` +
        `&autoload=false&libraries=services`;
      script.async = true;
      script.defer = true;
      script.dataset.kakaoMapsLoader = "true";
      script.addEventListener("load", onReady, { once: true });
      script.addEventListener("error", onError, { once: true });
      document.head.appendChild(script);
    };
  });

  kakaoMapsPromise = pending;
  startLoading();
  return pending;
}

export async function fetchPlaceSuggestions(input: string, options: SuggestionSearchOptions = {}) {
  const query = input.trim();
  if (query.length < 2) {
    return [] as PlaceSuggestion[];
  }

  const kakao = await loadKakaoMaps();
  const places = new kakao.maps.services.Places();
  const center =
    options.center &&
    typeof options.center.lat === "number" &&
    typeof options.center.lng === "number" &&
    !Number.isNaN(options.center.lat) &&
    !Number.isNaN(options.center.lng)
      ? options.center
      : null;

  const baseSearchOptions = { size: 8 };
  // Kakao drops everything outside the radius, so a nearby search alone cannot find a famous place
  // in another part of the country: search everywhere too and let the scores decide.
  const searches: Array<Record<string, unknown>> = [
    ...(center
      ? [{
          ...baseSearchOptions,
          x: String(center.lng),
          y: String(center.lat),
          radius: Math.min(Math.max(options.radius ?? 5000, 0), 20000),
          sort: "accuracy",
        }]
      : []),
    baseSearchOptions,
  ];

  async function runKeywordSearch(searchOptions: Record<string, unknown>) {
    return new Promise<any[]>((resolve, reject) => {
      places.keywordSearch(
        query,
        (data: any[], status: string) => {
          if (status === kakao.maps.services.Status.OK) {
            resolve(data);
            return;
          }

          if (status === kakao.maps.services.Status.ZERO_RESULT) {
            resolve([]);
            return;
          }

          reject(new Error(translate("map.kakao.search", { status })));
        },
        searchOptions,
      );
    });
  }

  const groupedResults = await Promise.all(searches.map(runKeywordSearch));

  const merged = new Map<string, PlaceSuggestion>();

  groupedResults.flat().forEach((item) => {
    const suggestion = normalizePlaceItem(item);
    if (!merged.has(suggestion.placeId)) {
      merged.set(suggestion.placeId, suggestion);
    }
  });

  return Array.from(merged.values()).sort((a, b) => {
    const scoreDiff = scoreSuggestion(b, query) - scoreSuggestion(a, query);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }

    const aDistance =
      typeof a.distanceMeters === "number" ? a.distanceMeters : Number.POSITIVE_INFINITY;
    const bDistance =
      typeof b.distanceMeters === "number" ? b.distanceMeters : Number.POSITIVE_INFINITY;

    return aDistance - bDistance;
  });
}

export async function fetchPlaceDetails(placeId: string) {
  const cached = placeDetailsCache.get(placeId);

  if (cached) {
    return cached;
  }

  throw new Error(translate("map.kakao.reselect"));
}

export type { PlaceDetails, PlaceSuggestion, SuggestionSearchOptions };
