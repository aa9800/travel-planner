import { localizeServerMessage } from "@/i18n/serverMessages";
import { useT, useLocale } from "@/i18n/LanguageProvider";
import { useEffect, useState, type FormEvent } from "react";
import type { TravelRegion } from "@travel/shared";
import { CheckCircle2, History, LoaderCircle, MapPin, Plus, Youtube } from "lucide-react";
import {
  fetchAiLabOverview,
  runAiExtraction,
  saveAiPlace,
  type AiLabExtraction,
} from "@/lib/contentApi";
import { travelRegionOptions } from "@/lib/travelRegion";

export function AiLabPage() {
  const t = useT();
  const locale = useLocale();
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [travelRegion, setTravelRegion] = useState<TravelRegion>("korea");
  const [extractions, setExtractions] = useState<AiLabExtraction[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savingPlaceId, setSavingPlaceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadAiLabOverview() {
      try {
        const data = await fetchAiLabOverview();

        if (isMounted) {
          setExtractions(data.extractions);
        }
      } catch {
        if (isMounted) {
          setExtractions([]);
        }
      }
    }

    void loadAiLabOverview();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!youtubeUrl.trim()) {
      setError(t("extract.urlRequired"));
      return;
    }

    setIsSubmitting(true);
    setError("");
    setFeedback("");

    try {
      const result = await runAiExtraction({
        youtubeUrl: youtubeUrl.trim(),
        travelRegion,
      });

      setFeedback(localizeServerMessage(result.message, "common.done"));
      setExtractions(result.overview.extractions);
      setYoutubeUrl("");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : t("extract.error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSavePlace(placeId: string) {
    setSavingPlaceId(placeId);
    setError("");
    setFeedback("");

    try {
      const result = await saveAiPlace(placeId);
      setFeedback(localizeServerMessage(result.message, "common.done"));
      setExtractions(result.overview.extractions);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("extract.saveError"),
      );
    } finally {
      setSavingPlaceId(null);
    }
  }

  const latestExtraction = extractions[0] ?? null;

  return (
    <div className="single-column-page">
      {error ? <p className="form-feedback form-feedback--error">{error}</p> : null}
      {feedback ? <p className="form-feedback form-feedback--success">{feedback}</p> : null}

      <section className="lab-hero" aria-labelledby="extract-title">
        <div className="page-head">
          <h1 id="extract-title">{t("extract.title")}</h1>
          <p>{t("extract.lede")}</p>
        </div>
        <form className="lab-hero__input" onSubmit={handleSubmit}>
          <label className="lab-input">
            <Youtube size={18} aria-hidden="true" />
            <span className="sr-only">{t("extract.urlLabel")}</span>
            <input
              type="url"
              inputMode="url"
              autoComplete="off"
              value={youtubeUrl}
              onChange={(event) => {
                setYoutubeUrl(event.target.value);
                setError("");
              }}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </label>

          <select
            aria-label={t("extract.regionLabel")}
            className="setup-select setup-select--compact"
            value={travelRegion}
            onChange={(event) => setTravelRegion(event.target.value as TravelRegion)}
          >
            {travelRegionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <button className="button button--primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? <LoaderCircle size={16} className="spin" /> : <MapPin size={16} />}
            {isSubmitting ? t("extract.analyzing") : t("extract.analyze")}
          </button>
        </form>
      </section>

      <div className="lab-hero__grid">
          <article className="info-card">
            <div className="info-card__icon">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <h3>{t("extract.recentPlaces")}</h3>
              <div className="place-list">
                {(latestExtraction?.places ?? []).length > 0 ? (
                  latestExtraction?.places.map((place) => (
                    <div key={place.id} className="place-list__item">
                      <div>
                        <span>{place.name}</span>
                        <small>{place.address}</small>
                      </div>
                      {place.isSaved ? (
                        <button
                          type="button"
                          disabled
                          className="place-list__button place-list__button--saved"
                        >
                          {t("extract.saved")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="place-list__button"
                          onClick={() => void handleSavePlace(place.id)}
                          disabled={savingPlaceId === place.id}
                          aria-label={t("extract.savePlace", { name: place.name })}
                        >
                          {savingPlaceId === place.id ? (
                            <LoaderCircle size={14} className="spin" />
                          ) : (
                            <Plus size={14} />
                          )}
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="place-list__empty">
                    {t("extract.emptyPlaces")}
                  </p>
                )}
              </div>
            </div>
          </article>

          <article className="info-card">
            <div className="info-card__icon">
              <History size={18} />
            </div>
            <div>
              <h3>{t("extract.history")}</h3>
              <div className="ai-history">
                {extractions.length > 0 ? (
                  extractions.map((extraction) => (
                    <div key={extraction.id} className="ai-history__item">
                      <strong>{extraction.videoTitle}</strong>
                      <p>{t("extract.placesFound", { count: extraction.places.length })}</p>
                      <span>{new Date(extraction.requestedAt).toLocaleString(locale)}</span>
                    </div>
                  ))
                ) : (
                  <p className="place-list__empty">
                    {t("extract.emptyHistory")}
                  </p>
                )}
              </div>
            </div>
          </article>
      </div>
    </div>
  );
}
