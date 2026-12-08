import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware.js";
import { getAiLabOverview, saveAiExtractedPlace } from "./aiLab.repository.js";
import { analyzeYoutubeVideo } from "./aiLab.service.js";

export const aiLabRouter = Router();

aiLabRouter.use(requireAuth);

aiLabRouter.get("/overview", async (req, res, next) => {
  try {
    const data = await getAiLabOverview(req.auth.userId);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
});

aiLabRouter.post("/extract", async (req, res, next) => {
  try {
    const { youtubeUrl, travelRegion } = req.body ?? {};

    const result = await analyzeYoutubeVideo({
      userId: req.auth.userId,
      youtubeUrl,
      travelRegion,
    });

    const overview = await getAiLabOverview(req.auth.userId);
    let mergedOverview = overview;

    if (result.extraction) {
      const existingIndex = overview.extractions.findIndex(
        (item) => item.id === result.extraction.id,
      );
      const nextExtractions = [...overview.extractions];

      if (existingIndex >= 0) {
        const current = nextExtractions[existingIndex];
        const existingKeys = new Set(
          current.places.map((place) => String(place.id)),
        );
        const extraPlaces = result.extraction.places.filter(
          (place) => !existingKeys.has(String(place.id)),
        );
        nextExtractions[existingIndex] = {
          ...current,
          places: [...current.places, ...extraPlaces],
        };
      } else {
        nextExtractions.unshift(result.extraction);
      }

      mergedOverview = {
        extractedPlaces: nextExtractions[0]?.places.map((place) => place.name) ?? [],
        extractions: nextExtractions,
      };
    }

    res.status(201).json({
      ...result,
      overview: mergedOverview,
    });
  } catch (error) {
    next(error);
  }
});

aiLabRouter.post("/places/:placeId/save", async (req, res, next) => {
  try {
    const extractedPlaceId = Number(req.params.placeId);
    if (!Number.isSafeInteger(extractedPlaceId) || extractedPlaceId <= 0) {
      res.status(404).json({
        message: "저장할 AI 장소를 찾지 못했습니다.",
      });
      return;
    }

    const saved = await saveAiExtractedPlace(req.auth.userId, extractedPlaceId);

    if (!saved) {
      res.status(404).json({
        message: "저장할 AI 장소를 찾지 못했습니다.",
      });
      return;
    }

    const overview = await getAiLabOverview(req.auth.userId);

    res.status(200).json({
      message: "선택한 장소를 마이페이지에 저장했습니다.",
      overview,
    });
  } catch (error) {
    next(error);
  }
});
