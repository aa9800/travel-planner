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
    const response = await fetch(input, { ...init, headers });
    // The session ended: let the header check it again instead of still showing the account.
    if (response.status === 401) window.dispatchEvent(new Event("auth-changed"));
    return response;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new Error(translate("common.networkError"));
  }
}
