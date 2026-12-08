import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Tests set TRIPFLOW_SKIP_DOTENV=1 so a developer's apps/api/.env cannot change their results.
if (process.env.TRIPFLOW_SKIP_DOTENV !== "1") {
  dotenv.config({
    path: path.resolve(__dirname, "../../.env"),
  });
}

// Whitespace-only counts as missing; a set value is returned as is.
function requireEnv(name) {
  const value = process.env[name];

  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

// An empty or whitespace-only variable counts as unset, so `PORT=` in .env keeps the default.
function readEnv(name) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readBoolean(name, fallback) {
  const value = readEnv(name)?.toLowerCase();

  if (["1", "true", "yes", "on"].includes(value)) {
    return true;
  }

  if (["0", "false", "no", "off"].includes(value)) {
    return false;
  }

  return fallback;
}

export const env = {
  port: Number(readEnv("PORT") ?? 4000),
  // Set TRUST_PROXY only behind one reverse proxy (TLS terminator) that sets X-Forwarded-*.
  trustProxy: readBoolean("TRUST_PROXY", false),
  cookie: {
    secure: readBoolean("COOKIE_SECURE", readEnv("NODE_ENV") === "production"),
  },
  clientOrigin: readEnv("CLIENT_ORIGIN") ?? "http://127.0.0.1:5173",
  mysql: {
    host: requireEnv("MYSQL_HOST"),
    port: Number(readEnv("MYSQL_PORT") ?? 3306),
    user: requireEnv("MYSQL_USER"),
    password: requireEnv("MYSQL_PASSWORD"),
    database: requireEnv("MYSQL_DATABASE"),
  },
  session: {
    store: readEnv("SESSION_STORE") ?? "memory",
    cookieName: readEnv("SESSION_COOKIE_NAME") ?? "tm_session",
    ttlSeconds: Number(readEnv("SESSION_TTL_SECONDS") ?? 60 * 60 * 24 * 7),
    defaultTtlSeconds: Number(
      readEnv("SESSION_DEFAULT_TTL_SECONDS") ??
        readEnv("SESSION_TTL_SECONDS") ??
        60 * 60 * 24 * 7,
    ),
    rememberTtlSeconds: Number(readEnv("SESSION_REMEMBER_TTL_SECONDS") ?? 60 * 60 * 24 * 30),
  },
  redis: {
    url: readEnv("REDIS_URL") ?? "redis://127.0.0.1:6379",
    configured: Boolean(readEnv("REDIS_URL")),
  },
  apiDailyCap: {
    places: readEnv("API_DAILY_CAP_PLACES"),
    geocoding: readEnv("API_DAILY_CAP_GEOCODING"),
    routes: readEnv("API_DAILY_CAP_ROUTES"),
    gemini: readEnv("API_DAILY_CAP_GEMINI"),
  },
  googleMaps: {
    serverApiKey: readEnv("GOOGLE_MAPS_SERVER_API_KEY") ?? "",
  },
  kakao: {
    restApiKey: readEnv("KAKAO_REST_API_KEY") ?? "",
  },
  gemini: {
    apiKey: readEnv("GEMINI_API_KEY") ?? "",
    model: readEnv("GEMINI_MODEL") ?? "gemini-2.5-flash",
  },
  ytDlp: {
    // Unset: try yt-dlp on PATH, then a binary in tools/.
    path: readEnv("YT_DLP_PATH"),
  },
};
