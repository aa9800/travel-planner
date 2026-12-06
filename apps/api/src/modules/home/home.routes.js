import { Router } from "express";
import { resolveRequestLang } from "../../lib/requestLang.js";
import { getHomeContent } from "../content/content.repository.js";

export const homeRouter = Router();

homeRouter.get("/", async (req, res, next) => {
  try {
    const data = await getHomeContent(resolveRequestLang(req));
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
});
