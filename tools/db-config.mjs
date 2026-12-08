// Same dev defaults as compose.yaml; override with MYSQL_* env vars.
// Empty or whitespace-only values count as unset; set values are used as written.
function readEnv(name, fallback) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() !== "" ? value : fallback;
}

export const dbConfig = {
  host: readEnv("MYSQL_HOST", "127.0.0.1"),
  port: Number(readEnv("MYSQL_PORT", "3306")),
  user: readEnv("MYSQL_USER", "travel"),
  password: readEnv("MYSQL_PASSWORD", "travel_dev_password"),
  database: readEnv("MYSQL_DATABASE", "travel"),
  charset: "utf8mb4",
};
