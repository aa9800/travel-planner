// Import before any src/ module. A developer's apps/api/.env must not leak into tests.
process.env.TRIPFLOW_SKIP_DOTENV = "1";
// Import before any src/ module: env.js requires these, and tests must never reach a real DB.
process.env.MYSQL_HOST ||= "127.0.0.1";
process.env.MYSQL_USER ||= "test";
process.env.MYSQL_PASSWORD ||= "test";
process.env.MYSQL_DATABASE ||= "test";
process.env.SESSION_STORE = "memory";
