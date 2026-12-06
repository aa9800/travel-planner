// Returns the trimmed URL when it is an absolute http(s) URL, otherwise null.
// Used for every user- or provider-supplied link the web renders as <a href>.
export function toSafeHttpUrl(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
}

// For writes to a VARCHAR(maxLength) URL column: a longer URL is dropped (null), never cut,
// because a truncated link points somewhere else.
export function toStorableHttpUrl(value, maxLength = 255) {
  const url = toSafeHttpUrl(value);
  return url !== null && url.length <= maxLength ? url : null;
}
