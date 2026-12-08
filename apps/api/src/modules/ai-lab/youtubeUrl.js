const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);
const SHORT_HOST = "youtu.be";
const PATH_FORMS = new Set(["shorts", "embed", "live"]);

function pickVideoId(url) {
  const segments = url.pathname.split("/").filter(Boolean);

  if (url.hostname === SHORT_HOST) {
    return segments.length === 1 ? segments[0] : "";
  }

  if (!YOUTUBE_HOSTS.has(url.hostname)) {
    return "";
  }

  if (segments.length === 1 && segments[0] === "watch") {
    return url.searchParams.get("v") ?? "";
  }

  if (segments.length === 2 && PATH_FORMS.has(segments[0])) {
    return segments[1];
  }

  return "";
}

// Returns the 11-char video id for an allowlisted YouTube URL, or "" otherwise.
export function extractYouTubeVideoId(youtubeUrl) {
  try {
    const url = new URL(String(youtubeUrl ?? "").trim());

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }

    if (url.username || url.password || url.port) {
      return "";
    }

    const videoId = pickVideoId(url);
    return VIDEO_ID_PATTERN.test(videoId) ? videoId : "";
  } catch {
    return "";
  }
}

export function toCanonicalYouTubeUrl(videoId) {
  if (!VIDEO_ID_PATTERN.test(String(videoId ?? ""))) {
    throw new Error("Invalid YouTube video id");
  }

  return `https://www.youtube.com/watch?v=${videoId}`;
}

// yt-dlp never sees user input: only a rebuilt URL, after "--" so it cannot be read as an option.
export function buildYtDlpArgs(videoId) {
  return [
    "--dump-single-json",
    "--no-warnings",
    "--skip-download",
    "--",
    toCanonicalYouTubeUrl(videoId),
  ];
}
