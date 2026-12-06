import { Router } from "express";
import { env } from "../../config/env.js";
import { getUserSession } from "../auth/session.store.js";
import { canViewPlace, isPrivatePlace } from "./places.access.js";
import { getPlaceAccess, getPlaceDetail } from "./places.repository.js";

export const placesRouter = Router();

// Login is optional: community route pages show place details to anonymous visitors.
placesRouter.get("/:placeId", async (req, res, next) => {
  try {
    const session = await getUserSession(req.cookies?.[env.session.cookieName]);
    const viewerUserId = session?.userId ?? null;
    const place = await getPlaceDetail(req.params.placeId, viewerUserId);
    let visible = Boolean(place);

    if (place && isPrivatePlace(place)) {
      const access = await getPlaceAccess(place.id, viewerUserId);
      visible = canViewPlace(place, access);
    }

    // A hidden place answers like a missing one so ids cannot be probed.
    if (!visible) {
      res.status(404).json({
        message: "장소 정보를 찾을 수 없습니다.",
      });
      return;
    }

    res.status(200).json({ place });
  } catch (error) {
    next(error);
  }
});
