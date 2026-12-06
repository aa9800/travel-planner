import { getLanguage, translate } from "@/i18n/LanguageProvider";

/**
 * fetch that turns a network failure ("Failed to fetch") into a readable,
 * translated message. HTTP error statuses are still handled by each caller.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", getLanguage());
  }

  try {
    return await fetch(input, { ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new Error(translate("common.networkError"));
  }
}
