import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { apiRouter } from "./routes/index.js";

export function createApp() {
  const app = express();

  if (env.trustProxy) {
    app.set("trust proxy", 1);
  }
  const allowedOrigins = env.clientOrigin
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        const error = new Error("허용되지 않은 출처입니다.");
        error.status = 403;
        callback(error);
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "travel-master-api",
      timestamp: new Date().toISOString(),
      sessionStore: env.session.store,
    });
  });

  app.use("/api", apiRouter);

  app.use((error, _req, res, _next) => {
    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;

    // Only deliberate 4xx messages reach the client; 5xx details (SQL, hosts, stack) stay in the log.
    if (status >= 500) {
      console.error(error);
      res.status(status).json({ message: "서버 오류가 발생했습니다." });
      return;
    }

    res.status(status).json({
      message: error.message || "요청을 처리할 수 없습니다.",
    });
  });

  return app;
}
