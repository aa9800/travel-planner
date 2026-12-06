import { localizeServerMessage } from "@/i18n/serverMessages";
import { translate, useT } from "@/i18n/LanguageProvider";
import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Megaphone, Plus, Send } from "lucide-react";
import type { MarketRoute } from "@travel/shared";
import type { MessageKey } from "@/i18n/ko";
import { RouteMarketCard } from "@/components/cards/RouteMarketCard";
import {
  fetchCommunityRoutes,
  publishCommunityRoute,
  type CommunityRouteSummary,
} from "@/lib/contentApi";
import { fetchTrips, type TripListItem } from "@/lib/tripsApi";

const themeOptions: Array<{
  value: MarketRoute["theme"];
  label: MessageKey;
}> = [
  { value: "urban", label: "community.theme.urban" },
  { value: "cafe", label: "community.theme.cafe" },
  { value: "walking", label: "community.theme.walking" },
  { value: "coast", label: "community.theme.coast" },
];

export function CommunityPage() {
  const t = useT();
  const [routes, setRoutes] = useState<CommunityRouteSummary[]>([]);
  const [myTrips, setMyTrips] = useState<TripListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [publishDestination, setPublishDestination] = useState("");
  const [publishTitle, setPublishTitle] = useState("");
  const [publishDescription, setPublishDescription] = useState("");
  const [publishTags, setPublishTags] = useState("");
  const [publishTheme, setPublishTheme] = useState<MarketRoute["theme"]>("urban");

  useEffect(() => {
    let isMounted = true;

    async function loadRoutes() {
      setLoading(true);
      setError("");

      try {
        const [communityResult, tripsResult] = await Promise.allSettled([
          fetchCommunityRoutes(),
          fetchTrips(),
        ]);

        if (!isMounted) {
          return;
        }

        if (communityResult.status === "fulfilled") {
          setRoutes(communityResult.value.routes);
        } else {
          throw communityResult.reason;
        }

        if (tripsResult.status === "fulfilled") {
          setMyTrips(tripsResult.value.items);
        } else {
          setMyTrips([]);
        }
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : translate("community.feedError"),
        );
        setRoutes([]);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadRoutes();

    return () => {
      isMounted = false;
    };
  }, []);

  const publishableTrips = useMemo(
    () => myTrips.filter((trip) => trip.isSaved || trip.status === "optimized"),
    [myTrips],
  );
  const selectedTrip = useMemo(
    () => myTrips.find((trip) => trip.id === selectedTripId) ?? null,
    [myTrips, selectedTripId],
  );

  async function handlePublishRoute() {
    if (!publishTitle.trim()) {
      setError(translate("community.titleRequired"));
      return;
    }

    setIsPublishing(true);
    setError("");
    setFeedback("");

    try {
      const result = await publishCommunityRoute({
        tripId: selectedTripId || undefined,
        title: publishTitle.trim(),
        description:
          publishDescription.trim() ||
          translate("community.defaultDescription", {
            destination: selectedTrip?.destination ?? (publishDestination.trim() || translate("community.destinationFallback")),
          }),
        theme: publishTheme,
        tags: publishTags
          .split(",")
          .map((tag) => tag.replace(/^#/, "").trim())
          .filter(Boolean),
        destination: selectedTrip?.destination ?? publishDestination.trim(),
      });
      const nextRoutes = await fetchCommunityRoutes();

      setRoutes(nextRoutes.routes);
      setFeedback(localizeServerMessage(result.message, "common.done"));
      setIsComposerOpen(false);
      setSelectedTripId("");
      setPublishDestination("");
      setPublishTitle("");
      setPublishDescription("");
      setPublishTags("");
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : translate("community.publishError"),
      );
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <div className="single-column-page">
      {error ? <p className="form-feedback form-feedback--error">{error}</p> : null}
      {feedback ? <p className="form-feedback form-feedback--success">{feedback}</p> : null}

      <section className="community-publish-bar">
        <div>
          <span>
            <Megaphone size={15} />
            {t("community.composeLabel")}
          </span>
          <strong>{t("community.composePrompt")}</strong>
        </div>
        <button
          type="button"
          className="button button--primary"
          onClick={() => setIsComposerOpen((current) => !current)}
        >
          <Plus size={16} />
          {isComposerOpen ? t("community.composeClose") : t("community.composeOpen")}
        </button>
      </section>

      {isComposerOpen ? (
        <section className="community-publish-card">
          <div className="community-publish-card__grid">
            <label className="profile-field">
              <span>{t("community.linkTrip")}</span>
              <select
                value={selectedTripId}
                onChange={(event) => {
                  const nextTrip = myTrips.find((trip) => trip.id === event.target.value);
                  setSelectedTripId(event.target.value);
                  setPublishTitle((current) => current || nextTrip?.title || "");
                  setPublishDestination((current) => current || nextTrip?.destination || "");
                }}
              >
                <option value="">{t("community.noTrip")}</option>
                {publishableTrips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.title} | {trip.destination}
                  </option>
                ))}
              </select>
            </label>

            <label className="profile-field">
              <span>{t("community.theme")}</span>
              <select
                value={publishTheme}
                onChange={(event) => setPublishTheme(event.target.value as MarketRoute["theme"])}
              >
                {themeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!selectedTripId ? (
            <label className="profile-field">
              <span>{t("community.destination")}</span>
              <input
                type="text"
                value={publishDestination}
                onChange={(event) => setPublishDestination(event.target.value)}
                placeholder={t("community.destinationPlaceholder")}
              />
            </label>
          ) : null}

          <label className="profile-field">
            <span>{t("community.postTitle")}</span>
            <input
              type="text"
              value={publishTitle}
              onChange={(event) => setPublishTitle(event.target.value)}
              placeholder={t("community.postTitlePlaceholder")}
            />
          </label>

          <label className="profile-field">
            <span>{t("community.postBody")}</span>
            <textarea
              value={publishDescription}
              onChange={(event) => setPublishDescription(event.target.value)}
              placeholder={t("community.postBodyPlaceholder")}
            />
          </label>

          <label className="profile-field">
            <span>{t("community.tags")}</span>
            <input
              type="text"
              value={publishTags}
              onChange={(event) => setPublishTags(event.target.value)}
              placeholder={t("community.tagsPlaceholder")}
            />
          </label>

          <div className="community-publish-card__actions">
            <button
              type="button"
              className="button button--primary"
              onClick={() => void handlePublishRoute()}
              disabled={isPublishing}
            >
              {isPublishing ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
              {isPublishing ? t("community.publishing") : t("community.publish")}
            </button>
          </div>
        </section>
      ) : null}

      {loading ? (
        <section className="community-feed-empty">
          <LoaderCircle size={18} className="spin" />
          <p>{t("community.feedLoading")}</p>
        </section>
      ) : routes.length > 0 ? (
        <section className="community-post-feed">
          {routes.map((route) => (
            <RouteMarketCard key={route.id} route={route} />
          ))}
        </section>
      ) : (
        <section className="community-feed-empty">
          <p>{t("community.feedEmpty")}</p>
        </section>
      )}
    </div>
  );
}
