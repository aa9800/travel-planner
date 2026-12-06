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
