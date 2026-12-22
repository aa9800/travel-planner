import { localizeServerMessage } from "@/i18n/serverMessages";
import { getLanguage, translate, useLanguage, useT, type Language } from "@/i18n/LanguageProvider";
import { createCommunityRoutesGuard } from "@/lib/communityRoutesGuard";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, LoaderCircle, Plus, Send, SlidersHorizontal } from "lucide-react";
import type { MarketRoute } from "@travel/shared";
import type { MessageKey } from "@/i18n/ko";
import { RouteMarketCard } from "@/components/cards/RouteMarketCard";
import {
  fetchCommunityRoutes,
  publishCommunityRoute,
  type CommunityRouteSummary,
} from "@/lib/contentApi";
import { fetchSession } from "@/lib/authApi";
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
  const [lang] = useLanguage();
  const [routes, setRoutes] = useState<CommunityRouteSummary[]>([]);
  const [myTrips, setMyTrips] = useState<TripListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [publishDestination, setPublishDestination] = useState("");
  const [publishTitle, setPublishTitle] = useState("");
  const [publishDescription, setPublishDescription] = useState("");
  const [publishTags, setPublishTags] = useState("");
  const [publishTheme, setPublishTheme] = useState<MarketRoute["theme"]>("urban");
  const [selectedTheme, setSelectedTheme] = useState<"all" | MarketRoute["theme"]>("all");
  const [selectedDestination, setSelectedDestination] = useState<string>("all");
  const hasLoadedRoutesRef = useRef(false);
  const activeLangRef = useRef<Language>(lang);
  activeLangRef.current = lang;
  const isMountedRef = useRef(true);
  const routesGuardRef = useRef(
    createCommunityRoutesGuard<Language | "__lang_mismatch__">(() =>
      activeLangRef.current === getLanguage() ? activeLangRef.current : "__lang_mismatch__",
    ),
  );
  const themeRadioRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    isMountedRef.current = true;
    routesGuardRef.current.activate();
    return () => {
      isMountedRef.current = false;
      routesGuardRef.current.dispose();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadMyTrips() {
      try {
        const session = await fetchSession();
        if (!isMounted || !session.authenticated) {
          if (isMounted) {
            setMyTrips([]);
          }
          return;
        }
        const tripsResult = await fetchTrips();
        if (isMounted) {
          setMyTrips(tripsResult.items);
        }
      } catch {
        if (isMounted) {
          setMyTrips([]);
        }
      }
    }

    void loadMyTrips();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const request = routesGuardRef.current.begin(lang);

    async function loadRoutes() {
      if (!hasLoadedRoutesRef.current) {
        setLoading(true);
      }
      setError("");

      try {
        const communityResult = await fetchCommunityRoutes();

        if (!request.isCurrent()) {
          return;
        }

        hasLoadedRoutesRef.current = true;
        setRoutes(communityResult.routes);
      } catch (loadError) {
        if (!request.isCurrent()) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : translate("community.feedError"),
        );
        if (!hasLoadedRoutesRef.current) {
          setRoutes([]);
        }
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
        }
      }
    }

    void loadRoutes();

    return () => {
      routesGuardRef.current.invalidate();
    };
  }, [lang]);

  const publishableTrips = useMemo(
    () => myTrips.filter((trip) => trip.isSaved || trip.status === "optimized"),
    [myTrips],
  );
  const selectedTrip = useMemo(
    () => myTrips.find((trip) => trip.id === selectedTripId) ?? null,
    [myTrips, selectedTripId],
  );
  const destinations = useMemo(() => {
    const unique = new Set<string>();
    for (const route of routes) {
      const value = route.destination.trim();
      if (value) unique.add(value);
    }
    return [...unique].sort((a, b) => a.localeCompare(b));
  }, [routes]);

  useEffect(() => {
    if (
      selectedDestination !== "all" &&
      destinations.length > 0 &&
      !destinations.includes(selectedDestination)
    ) {
      setSelectedDestination("all");
    }
  }, [destinations, selectedDestination]);

  const allThemeValues = useMemo<Array<"all" | MarketRoute["theme"]>>(
    () => ["all", ...themeOptions.map((option) => option.value)],
    [],
  );

  function handleThemeRadioKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % allThemeValues.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + allThemeValues.length) % allThemeValues.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = allThemeValues.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    setSelectedTheme(allThemeValues[nextIndex]);
    themeRadioRefs.current[nextIndex]?.focus();
  }
  const themeCounts = useMemo(() => {
    const counts: Record<MarketRoute["theme"], number> = {
      urban: 0,
      cafe: 0,
      walking: 0,
      coast: 0,
    };
    for (const route of routes) {
      if (route.theme in counts) {
        counts[route.theme] += 1;
      }
    }
    return counts;
  }, [routes]);
  const filteredRoutes = useMemo(
    () =>
      routes.filter((route) => {
        if (selectedTheme !== "all" && route.theme !== selectedTheme) return false;
        if (selectedDestination !== "all" && route.destination.trim() !== selectedDestination) {
          return false;
        }
        return true;
      }),
    [routes, selectedTheme, selectedDestination],
  );
  const activeFilterCount =
    (selectedTheme !== "all" ? 1 : 0) + (selectedDestination !== "all" ? 1 : 0);
  const hasActiveFilter = activeFilterCount > 0;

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
      if (!isMountedRef.current) {
        return;
      }
      setFeedback(localizeServerMessage(result.message, "common.done"));
      setIsComposerOpen(false);
      setSelectedTripId("");
      setPublishDestination("");
      setPublishTitle("");
      setPublishDescription("");
      setPublishTags("");
      // Its own error: a failed refresh must not look like a failed post, or it gets posted twice.
      void reloadRoutes();
    } catch (publishError) {
      if (isMountedRef.current) {
        setError(
          publishError instanceof Error
            ? publishError.message
            : translate("community.publishError"),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsPublishing(false);
      }
    }
  }

  async function reloadRoutes() {
    const request = routesGuardRef.current.begin(getLanguage());
    try {
      const nextRoutes = await fetchCommunityRoutes();
      if (!request.isCurrent()) return;
      hasLoadedRoutesRef.current = true;
      setRoutes(nextRoutes.routes);
      setLoading(false);
    } catch {
      if (request.isCurrent()) {
        setLoading(false);
        setError(translate("community.reloadError"));
      }
    }
  }

  return (
    <div className="single-column-page">
      <header className="page-head">
        <h1>{t("community.title")}</h1>
        <p>{t("community.lede")}</p>
      </header>

      {error ? <p className="form-feedback form-feedback--error">{error}</p> : null}
      {feedback ? <p className="form-feedback form-feedback--success">{feedback}</p> : null}

      <div className="community-layout">
        <aside className="community-rail" aria-label={t("community.railLabel")}>
          <div className="community-rail__mobile-bar">
            <button
              type="button"
              className={
                hasActiveFilter
                  ? "community-rail__filter-toggle is-active"
                  : "community-rail__filter-toggle"
              }
              aria-expanded={isFilterOpen}
              aria-controls="community-rail-filters"
              onClick={() => setIsFilterOpen((current) => !current)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>
                {activeFilterCount > 0
                  ? t("community.filterToggleActive", { count: activeFilterCount })
                  : t("community.filterToggle")}
              </span>
              <ChevronDown size={15} className="community-rail__chevron" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button button--primary community-rail__mobile-cta"
              aria-expanded={isComposerOpen}
              onClick={() =>
                setIsComposerOpen((current) => {
                  const next = !current;
                  if (next) setIsFilterOpen(false);
                  return next;
                })
              }
            >
              <Plus size={16} aria-hidden="true" />
              {isComposerOpen ? t("community.composeClose") : t("community.composeOpen")}
            </button>
          </div>

          <section className="community-rail__block community-rail__compose">
            <h2 className="community-rail__heading">{t("community.composeLabel")}</h2>
            <p className="community-rail__copy">{t("community.composePrompt")}</p>
            <button
              type="button"
              className="button button--primary community-rail__cta"
              aria-expanded={isComposerOpen}
              onClick={() => setIsComposerOpen((current) => !current)}
            >
              <Plus size={16} aria-hidden="true" />
              {isComposerOpen ? t("community.composeClose") : t("community.composeOpen")}
            </button>
          </section>

          <div
            id="community-rail-filters"
            className={isFilterOpen ? "community-rail__filters is-open" : "community-rail__filters"}
          >
            <section className="community-rail__block">
              <h2 className="community-rail__heading">{t("community.filterTheme")}</h2>
              <div
                className="community-filter-list"
                role="radiogroup"
                aria-label={t("community.filterTheme")}
              >
                <button
                  ref={(node) => {
                    themeRadioRefs.current[0] = node;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selectedTheme === "all"}
                  tabIndex={selectedTheme === "all" ? 0 : -1}
                  className={
                    selectedTheme === "all"
                      ? "community-filter-item is-active"
                      : "community-filter-item"
                  }
                  onClick={() => setSelectedTheme("all")}
                  onKeyDown={(event) => handleThemeRadioKeyDown(event, 0)}
                >
                  <span>{t("community.filterAll")}</span>
                  <span className="tabular">{routes.length}</span>
                </button>
                {themeOptions.map((option, index) => (
                  <button
                    key={option.value}
                    ref={(node) => {
                      themeRadioRefs.current[index + 1] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selectedTheme === option.value}
                    tabIndex={selectedTheme === option.value ? 0 : -1}
                    className={
                      selectedTheme === option.value
                        ? "community-filter-item is-active"
                        : "community-filter-item"
                    }
                    onClick={() => setSelectedTheme(option.value)}
                    onKeyDown={(event) => handleThemeRadioKeyDown(event, index + 1)}
                  >
                    <span>{t(option.label)}</span>
                    <span className="tabular">{themeCounts[option.value]}</span>
                  </button>
                ))}
              </div>
            </section>

            {destinations.length > 0 ? (
              <section className="community-rail__block">
                <label className="community-rail__field">
                  <span className="community-rail__heading">{t("community.filterRegion")}</span>
                  <select
                    value={selectedDestination}
                    onChange={(event) => setSelectedDestination(event.target.value)}
                  >
                    <option value="all">{t("community.filterAllRegions")}</option>
                    {destinations.map((destination) => (
                      <option key={destination} value={destination}>
                        {destination}
                      </option>
                    ))}
                  </select>
                </label>
              </section>
            ) : null}
          </div>
        </aside>

        <div className="community-main">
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
                      setPublishTitle((current) =>
                        current && current !== selectedTrip?.title ? current : nextTrip?.title ?? "",
                      );
                      setPublishDestination((current) =>
                        current && current !== selectedTrip?.destination ? current : nextTrip?.destination ?? "",
                      );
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
          ) : filteredRoutes.length > 0 ? (
            <section className="community-post-feed" aria-label={t("community.feedLabel")}>
              {filteredRoutes.map((route) => (
                <RouteMarketCard key={route.id} route={route} />
              ))}
            </section>
          ) : routes.length > 0 && hasActiveFilter ? (
            <section className="community-feed-empty community-feed-empty--stack">
              <p>{t("community.filterEmpty")}</p>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => {
                  setSelectedTheme("all");
                  setSelectedDestination("all");
                }}
              >
                {t("community.filterReset")}
              </button>
            </section>
          ) : (
            <section className="community-feed-empty">
              <p>{t("community.feedEmpty")}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
