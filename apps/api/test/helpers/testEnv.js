// Import before any src/ module. A developer's apps/api/.env must not leak into tests.
process.env.TRIPFLOW_SKIP_DOTENV = "1";
// Clear ambient Redis and daily cap overrides so host shell state cannot affect tests.
delete process.env.REDIS_URL;
delete process.env.API_DAILY_CAP_PLACES;
delete process.env.API_DAILY_CAP_GEOCODING;
delete process.env.API_DAILY_CAP_ROUTES;
delete process.env.API_DAILY_CAP_GEMINI;
// Import before any src/ module: env.js requires these, and tests must never reach a real DB.
process.env.MYSQL_HOST ||= "127.0.0.1";
process.env.MYSQL_USER ||= "test";
process.env.MYSQL_PASSWORD ||= "test";
process.env.MYSQL_DATABASE ||= "test";
process.env.SESSION_STORE = "memory";
