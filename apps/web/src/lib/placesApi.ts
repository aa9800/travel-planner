import { localizeServerMessage } from "@/i18n/serverMessages";
import { apiFetch } from "@/lib/http";
import { translate } from "@/i18n/LanguageProvider";
import type { PlaceProvider } from "@travel/shared";
import { API_BASE_URL } from "./authApi";

export type PlaceDetail = {
  id: string;
  name: string;
  category: string;
  categoryKey: string;
  address: string;
  lat: number;
  lng: number;
  region: string;
  provider: PlaceProvider;
  providerPlaceId: string;
  phone: string;
  websiteUrl: string;
  providerUrl: string;
  openingHours: string[];
  sourceType: string;
  lastSyncedAt: string | null;
};

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data.message === "string"
        ? localizeServerMessage(data.message, "common.placeLoadError")
        : translate("common.placeLoadError");

    throw new Error(message);
  }

  return data as T;
}

export async function fetchPlaceDetail(placeId: string) {
  const normalizedPlaceId = String(placeId ?? "").trim();

  if (
    !normalizedPlaceId ||
    normalizedPlaceId === "undefined" ||
    normalizedPlaceId === "null"
  ) {
    throw new Error(translate("common.placeIdMissing"));
  }

  const response = await apiFetch(`${API_BASE_URL}/places/${encodeURIComponent(normalizedPlaceId)}`, {
    method: "GET",
    credentials: "include",
  });

  return parseJson<{ place: PlaceDetail }>(response);
}
