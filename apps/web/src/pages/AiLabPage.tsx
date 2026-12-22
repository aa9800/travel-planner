import { localizeServerMessage } from "@/i18n/serverMessages";
import { useT, useLocale } from "@/i18n/LanguageProvider";
import { useEffect, useState, type FormEvent } from "react";
import type { TravelRegion } from "@travel/shared";
import { LoaderCircle, MapPin, Plus, Youtube } from "lucide-react";
import { fetchSession } from "@/lib/authApi";
import {
  fetchAiLabOverview,
  runAiExtraction,
  saveAiPlace,
  type AiLabExtraction,
  type AiLabPlace,
} from "@/lib/contentApi";
import {
  isExtractedPlaceVerified,
  preserveUnverifiedPlaces,
  resolveExtractionFeedbackTone,
} from "@/lib/aiLabPlaceStatus";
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
  const [feedbackTone, setFeedbackTone] = useState<"success" | "warn">("success");
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadAiLabOverview() {
      try {
        const session = await fetchSession();
        if (!isMounted || !session.authenticated) {
          if (isMounted) {
            setExtractions([]);
          }
          return;
        }

        const data = await fetchAiLabOverview();

        if (isMounted) {
          setExtractions(data.extractions);
        }
      } catch (loadError) {
        if (isMounted) {
          setExtractions([]);
          setError(loadError instanceof Error ? loadError.message : t("common.networkError"));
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

      const nextExtractions = result.overview.extractions;
      setFeedbackTone(resolveExtractionFeedbackTone(result.extraction, nextExtractions));
      setFeedback(localizeServerMessage(result.message, "common.done"));
      setExtractions(nextExtractions);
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

  async function handleSavePlace(place: AiLabPlace) {
    if (!isExtractedPlaceVerified(place)) {
      return;
    }

    setSavingPlaceId(place.id);
    setError("");
    setFeedback("");

    try {
      const result = await saveAiPlace(place.id);
      setFeedbackTone("success");
      setFeedback(localizeServerMessage(result.message, "common.done"));
      setExtractions((prev) => preserveUnverifiedPlaces(prev, result.overview.extractions));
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
  const extractedPlaces = latestExtraction?.places ?? [];
  const examplePlaces = [
    { name: t("extract.examplePlace1Name"), address: t("extract.examplePlace1Addr") },
    { name: t("extract.examplePlace2Name"), address: t("extract.examplePlace2Addr") },
    { name: t("extract.examplePlace3Name"), address: t("extract.examplePlace3Addr") },
  ];

  return (
    <div className="single-column-page">
      <header className="page-head">
        <h1 id="extract-title">{t("extract.title")}</h1>
        <p>{t("extract.lede")}</p>
      </header>

      {error ? <p className="form-feedback form-feedback--error">{error}</p> : null}
      {feedback ? <p className={`form-feedback form-feedback--${feedbackTone}`}>{feedback}</p> : null}

      <section className="lab-workbench-bar" aria-labelledby="extract-title">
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

      <div className="lab-workbench">
        <section className="lab-sheet" aria-labelledby="lab-places-heading">
          <div className="lab-sheet__head">
            <h2 id="lab-places-heading">{t("extract.recentPlaces")}</h2>
            <span className="lab-sheet__meta">
              {extractedPlaces.length > 0
                ? t("extract.placesFound", { count: extractedPlaces.length })
                : t("extract.exampleLabel")}
            </span>
          </div>

          {extractedPlaces.length > 0 ? (
            <ol className="lab-stop-list">
              {extractedPlaces.map((place, index) => {
                const verified = isExtractedPlaceVerified(place);
                return (
                  <li key={place.id} className="lab-stop-item">
                    <span className="lab-stop-num" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="lab-stop-copy">
                      <strong>
                        {place.name}
                        {!verified ? (
                          <span className="lab-example__tag">
                            {" "}
                            · {t("extract.locationUnverified")}
                          </span>
                        ) : null}
                      </strong>
                      <small>
                        {verified
                          ? place.address
                          : place.address || t("extract.locationUnverifiedHint")}
                      </small>
                    </div>
                    {place.isSaved ? (
                      <button
                        type="button"
                        disabled
                        className="place-list__button place-list__button--saved"
                      >
                        {t("extract.saved")}
                      </button>
                    ) : !verified ? (
                      <button
                        type="button"
                        disabled
                        className="place-list__button"
                        title={t("extract.locationUnverifiedHint")}
                        aria-label={t("extract.cannotSaveUnverified", { name: place.name })}
                      >
                        {t("extract.locationUnverified")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="place-list__button"
                        onClick={() => void handleSavePlace(place)}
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
                  </li>
                );
              })}
            </ol>
          ) : (
            <>
              <p className="place-list__empty">{t("extract.emptyPlaces")}</p>
              <div className="lab-example" aria-label={t("extract.exampleRegion")}>
                <p className="lab-example__note">{t("extract.exampleNote")}</p>
                <ol className="lab-stop-list lab-stop-list--example">
                  {examplePlaces.map((place, index) => (
                    <li key={place.name} className="lab-stop-item">
                      <span className="lab-stop-num" aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="lab-stop-copy">
                        <strong>{place.name}</strong>
                        <small>{place.address}</small>
                      </div>
                      <span className="lab-example__tag">{t("extract.exampleLabel")}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </section>

        <aside className="lab-aside" aria-labelledby="lab-history-heading">
          <div className="lab-sheet__head">
            <h2 id="lab-history-heading">{t("extract.history")}</h2>
          </div>

          {extractions.length > 0 ? (
            <div className="ai-history">
              {extractions.map((extraction) => (
                <div key={extraction.id} className="ai-history__item">
                  <strong>{extraction.videoTitle}</strong>
                  <p>{t("extract.placesFound", { count: extraction.places.length })}</p>
                  <span className="tabular">{new Date(extraction.requestedAt).toLocaleString(locale)}</span>
                </div>
              ))}
            </div>
          ) : (
            <>
              <p className="place-list__empty">{t("extract.emptyHistory")}</p>
              <div className="lab-example lab-example--compact">
                <span className="lab-example__tag">{t("extract.exampleLabel")}</span>
                <strong>{t("extract.exampleHistoryTitle")}</strong>
                <p className="lab-example__note">{t("extract.placesFound", { count: 3 })}</p>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
