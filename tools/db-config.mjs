// Same dev defaults as compose.yaml; override with MYSQL_* env vars.
export const dbConfig = {
  host: process.env.MYSQL_HOST ?? "127.0.0.1",
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER ?? "travel",
  password: process.env.MYSQL_PASSWORD ?? "travel_dev_password",
  database: process.env.MYSQL_DATABASE ?? "travel",
  charset: "utf8mb4",
};
