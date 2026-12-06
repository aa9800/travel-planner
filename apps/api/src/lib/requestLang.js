function parseAcceptLanguageHeader(headerValue) {
  if (typeof headerValue !== "string" || !headerValue.trim()) {
    return [];
  }

  return headerValue
    .split(",")
    .map((part, index) => {
      const segments = part.trim().split(";").map((item) => item.trim());
      const tag = (segments[0] ?? "").toLowerCase();
      let q = 1;

      for (const segment of segments.slice(1)) {
        if (/^q\s*=/i.test(segment)) {
          const match = /^q\s*=\s*(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/i.exec(segment);
          q = match ? Number(segment.split("=")[1].trim()) : 0;
        }
      }

      return { tag, q, index };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((left, right) => right.q - left.q || left.index - right.index);
}

/**
 * Resolves the request language ("en" or "ko") from the Accept-Language header.
 * Defaults to "ko" when missing or unsupported.
 */
export function resolveRequestLang(req) {
  const header =
    typeof req?.get === "function"
      ? req.get("accept-language")
      : req?.headers?.["accept-language"];

  for (const entry of parseAcceptLanguageHeader(header)) {
    if (entry.tag === "en" || entry.tag.startsWith("en-")) {
      return "en";
    }
    if (entry.tag === "ko" || entry.tag.startsWith("ko-")) {
      return "ko";
    }
  }

  return "ko";
}

/**
 * Returns the English text when lang is "en" and a non-empty English value exists;
 * otherwise preserves the original text.
 */
export function pickLocalizedText(lang, originalValue, englishValue) {
  if (lang === "en" && typeof englishValue === "string") {
    const trimmed = englishValue.trim();
    if (trimmed) {
      return trimmed;
    }
  }

  return originalValue ?? "";
}
