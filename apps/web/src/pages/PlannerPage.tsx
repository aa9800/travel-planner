import { localizeServerMessage } from "@/i18n/serverMessages";
import { getLocale, translate, useT } from "@/i18n/LanguageProvider";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Sparkles,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import type { PlannerStop } from "@travel/shared";
import { JourneyAnchorCard } from "@/components/planner/JourneyAnchorCard";
import { PlannerCanvas } from "@/components/planner/PlannerCanvas";
import { TimelineStopCard } from "@/components/planner/TimelineStopCard";
import { WeatherPanel } from "@/components/planner/WeatherPanel";
import { getDayAccent } from "@/lib/dayAccent";
import { PlaceDetailSheet } from "@/components/places/PlaceDetailSheet";
import type { PlaceDetail } from "@/lib/placesApi";
import { buildPreviewTripDetail, reorderStops } from "@/lib/plannerPreview";
import { fetchSession } from "@/lib/authApi";
import {
  fetchTripDetail,
  fetchTrips,
  reorderTripStops,
  saveTrip,
  type PlannerRouteSegment,
  type PlannerTripDetail,
  type TripListItem,
} from "@/lib/tripsApi";
import {
  fetchTripWeather,
  isWeatherDateInForecastRange,
  type TripWeather,
} from "@/lib/weatherApi";

const emptySummary = {
  totalDistanceKm: 0,
  totalTravelMinutes: 0,
  optimizationScore: 100,
};

function getSegmentModeLabel(mode?: string) {
  switch (mode) {
    case "walk":
      return translate("planner.mode.walk");
    case "car":
      return translate("planner.mode.car");
    case "taxi":
      return translate("planner.mode.taxi");
    case "subway":
      return translate("planner.mode.subway");
    case "bus":
      return translate("planner.mode.bus");
    default:
      return null;
  }
}

function getParkingHintForStop(
  stopIndex: number,
  routeSegments: PlannerRouteSegment[],
  hasStartPoint: boolean,
) {
  const nextSegmentIndex = hasStartPoint ? stopIndex + 1 : stopIndex;
  const nextSegment = routeSegments[nextSegmentIndex];

  if (nextSegment?.mode !== "walk") {
    return null;
  }

  const previousSegmentIndex = hasStartPoint ? stopIndex : stopIndex - 1;
  const previousSegment =
    previousSegmentIndex >= 0 ? routeSegments[previousSegmentIndex] : null;

  if (previousSegment?.mode === "walk") {
    return null;
  }

  return translate("planner.parkAndWalk");
}

function formatStartDate(dateValue: string) {
  if (!dateValue) {
    return "-";
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue);
  if (!match) {
    return dateValue;
  }

  // A stored DATE is a calendar date: format it in UTC so no time zone can shift the day.
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString(getLocale(), { month: "long", day: "numeric", timeZone: "UTC" });
}

function addDaysToDate(dateValue: string | undefined, offset: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const match = dateValue ? /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue) : null;

  if (!match) {
    const today = new Date();
    today.setDate(today.getDate() + offset);
    return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + offset));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function getWeatherPoint(detail: PlannerTripDetail | null) {
  const firstStopWithCoordinates = detail?.stops.find(
    (stop) => typeof stop.lat === "number" && typeof stop.lng === "number",
  );

  if (firstStopWithCoordinates) {
    return {
      lat: Number(firstStopWithCoordinates.lat),
      lng: Number(firstStopWithCoordinates.lng),
      locationName: firstStopWithCoordinates.name,
    };
  }

  const startPoint = detail?.tripConfig.startPoint;

  if (typeof startPoint?.lat === "number" && typeof startPoint?.lng === "number") {
    return {
      lat: startPoint.lat,
      lng: startPoint.lng,
      locationName: startPoint.name,
    };
  }

  return null;
}

function createPlaceDetailFromStop(stop: PlannerStop): PlaceDetail {
  return {
    id: stop.placeId ?? stop.providerPlaceId ?? stop.id,
    name: stop.name,
    category: stop.category,
    categoryKey: stop.categoryKey,
    address: stop.address ?? "",
    lat: stop.lat ?? 0,
    lng: stop.lng ?? 0,
    region: "",
    provider: stop.provider ?? "internal",
    providerPlaceId: stop.providerPlaceId ?? "",
    phone: stop.phone ?? "",
    websiteUrl: stop.websiteUrl ?? "",
    providerUrl: stop.providerUrl ?? "",
    openingHours: stop.openingHours ?? [],
    sourceType: "search",
    lastSyncedAt: null,
  };
}

export function PlannerPage() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tripDetail, setTripDetail] = useState<PlannerTripDetail | null>(null);
  const [myTrips, setMyTrips] = useState<TripListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [draggingStopId, setDraggingStopId] = useState<string | null>(null);
  const [dropTargetStopId, setDropTargetStopId] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedPlaceDetail, setSelectedPlaceDetail] = useState<PlaceDetail | null>(null);
  const [weather, setWeather] = useState<TripWeather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [weatherOutOfRange, setWeatherOutOfRange] = useState(false);

  const tripId = searchParams.get("tripId");
  const dayNumber = Number(searchParams.get("day") ?? "1");

  useEffect(() => {
    let isMounted = true;

    async function loadPlanner() {
      setLoading(true);
      setError("");

      try {
        const session = await fetchSession();

        if (!isMounted) {
          return;
        }

        if (!session.authenticated) {
          setMyTrips([]);
          setTripDetail(null);
          setError(localizeServerMessage("로그인이 필요합니다.", "planner.loadError"));
          return;
        }

        const tripList = await fetchTrips();

        if (!isMounted) {
          return;
        }

        setMyTrips(tripList.items);

        if (!tripId) {
          setTripDetail(null);
          return;
        }

        const detail = await fetchTripDetail(tripId, dayNumber);

        if (isMounted) {
          setTripDetail(detail);
        }
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : translate("planner.loadError"),
        );
        setTripDetail(null);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadPlanner();

    return () => {
      isMounted = false;
    };
  }, [dayNumber, tripId]);

  useEffect(() => {
    let isMounted = true;
    const weatherPoint = getWeatherPoint(tripDetail);

    if (!weatherPoint) {
      setWeather(null);
      setWeatherError("");
      setWeatherOutOfRange(false);
      setWeatherLoading(false);
      return;
    }

    const weatherDate = addDaysToDate(
      tripDetail?.trip.startDate,
      Math.max(0, (tripDetail?.selectedDayNumber ?? 1) - 1),
    );

    if (!isWeatherDateInForecastRange(weatherDate)) {
      setWeather(null);
      setWeatherError("");
      setWeatherOutOfRange(true);
      setWeatherLoading(false);
      return;
    }

    setWeatherOutOfRange(false);
    setWeatherLoading(true);
    setWeatherError("");

    fetchTripWeather({
      ...weatherPoint,
      date: weatherDate,
    })
      .then((nextWeather) => {
        if (isMounted) {
          setWeather(nextWeather);
        }
      })
      .catch((weatherLoadError) => {
        if (isMounted) {
          setWeather(null);
          setWeatherError(
            weatherLoadError instanceof Error
              ? weatherLoadError.message
              : translate("planner.weatherError"),
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setWeatherLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [tripDetail]);

  function handleDayChange(nextDayNumber: number) {
    if (!tripId) {
      return;
    }

    setSearchParams({
      tripId,
      day: String(nextDayNumber),
    });
  }

  function handleOpenTrip(nextTripId: string) {
    setSaveMessage("");
    setError("");
    setSearchParams({
      tripId: nextTripId,
      day: "1",
    });
  }

  async function handleSaveTrip() {
    if (!tripId || !tripDetail?.trip) {
      return;
    }

    setIsSaving(true);
    setError("");
    setSaveMessage("");

    try {
      if (tripDetail.trip.isSaved) {
        setSaveMessage(translate("planner.saveUpdated"));
        return;
      }

      const result = await saveTrip(tripId, tripDetail.selectedDayNumber);
      setTripDetail(result.trip);
      setSaveMessage(localizeServerMessage(result.message, "common.done"));
      setMyTrips((currentTrips) =>
        currentTrips.map((item) =>
          item.id === tripId
            ? {
                ...item,
                isSaved: true,
              }
            : item,
        ),
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : translate("planner.saveError"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDropReorder(targetStop: PlannerStop) {
    if (!tripId || !tripDetail || !draggingStopId || draggingStopId === targetStop.id) {
      setDraggingStopId(null);
      setDropTargetStopId(null);
      return;
    }

    const previousDetail = tripDetail;
    const reorderedStops = reorderStops(previousDetail.stops, draggingStopId, targetStop.id);
    const previewDetail = buildPreviewTripDetail(previousDetail, reorderedStops);

    setTripDetail(previewDetail);
    setDraggingStopId(null);
    setDropTargetStopId(null);
    setIsReordering(true);
    setError("");

    try {
      const result = await reorderTripStops(
        tripId,
        previousDetail.selectedDayNumber,
        reorderedStops.map((stop) => stop.id),
      );
      setTripDetail(result.trip);
    } catch (reorderError) {
      setTripDetail(previousDetail);
      setError(
        reorderError instanceof Error
          ? reorderError.message
          : translate("planner.reorderError"),
      );
    } finally {
      setIsReordering(false);
    }
  }

  const currentStops: PlannerStop[] = tripDetail?.stops ?? [];
  const currentRouteSegments: PlannerRouteSegment[] = tripDetail?.routeSegments ?? [];
  const startPoint = tripDetail?.tripConfig.startPoint ?? null;
  const displayStopsCount = currentStops.length;
  const currentSummary = tripDetail?.summary ?? emptySummary;
  const weatherLocationName = getWeatherPoint(tripDetail)?.locationName;

  const savedTrips = useMemo(() => myTrips.filter((item) => item.isSaved), [myTrips]);
  const currentTripItem = useMemo(
    () => savedTrips.find((item) => item.id === tripId) ?? null,
    [savedTrips, tripId],
  );
  const isSaved = Boolean(tripDetail?.trip.isSaved);
  const selectedDayAccent = getDayAccent(tripDetail?.selectedDayNumber ?? 1);
  const isCarryOverStart = (tripDetail?.selectedDayNumber ?? 1) > 1 && Boolean(startPoint);

  return (
    <div className="planner-page">
      <header className="page-head">
        <h1>{t("planner.title")}</h1>
        <p>{t("planner.lede")}</p>
      </header>

      {error ? <p className="form-feedback form-feedback--error">{error}</p> : null}
      {saveMessage ? <p className="form-feedback form-feedback--success">{saveMessage}</p> : null}

      {!tripId && !loading ? (
        <section className="planner-editor-card">
          <div className="planner-empty">
            <strong>{t("planner.noTrip")}</strong>
            <p>{t("planner.noTripHint")}</p>
            <Link to="/setup" className="button button--primary">
              {t("planner.newTrip")}
            </Link>
          </div>
        </section>
      ) : null}

      <div className="planner-layout">
        <section className="planner-sidebar">
          <div className="planner-sidebar__top planner-sidebar__top--stack">
            <span className="status-chip">{t("planner.viewMode")}</span>
            <div className="planner-trip-picker">
              <label>{t("planner.currentTrip")}</label>
              <strong>{tripDetail ? tripDetail.trip.title : loading ? t("common.loading") : "-"}</strong>
            </div>
            {tripId ? (
              <Link to={`/setup?tripId=${tripId}`} className="button button--secondary">
                <ArrowLeft size={16} />
                {t("planner.backToSetup")}
              </Link>
            ) : null}
          </div>

          <article className="planner-editor-card planner-day-card">
            <div className="planner-section-title">
              <h2>{t("planner.days")}</h2>
              <span className="planner-muted">
                {tripDetail ? t("planner.dayCount", { count: tripDetail.days.length }) : t("planner.waitingTrip")}
              </span>
            </div>

              <div className="day-switcher">
                {(tripDetail?.days ?? []).map((day) => (
                  <button
                    key={day.id}
                    className={day.dayNumber === tripDetail?.selectedDayNumber ? "is-active" : ""}
                    style={{
                      color:
                        day.dayNumber === tripDetail?.selectedDayNumber
                          ? "#ffffff"
                          : getDayAccent(day.dayNumber).text,
                      background:
                        day.dayNumber === tripDetail?.selectedDayNumber
                          ? getDayAccent(day.dayNumber).solid
                          : getDayAccent(day.dayNumber).soft,
                      border: `1px solid ${getDayAccent(day.dayNumber).border}`,
                      boxShadow:
                        day.dayNumber === tripDetail?.selectedDayNumber
                          ? `0 10px 20px ${getDayAccent(day.dayNumber).glow}`
                          : "none",
                    }}
                    onClick={() => handleDayChange(day.dayNumber)}
                  >
                    {day.dayNumber}
                </button>
              ))}
            </div>
          </article>

          <article
            className="planner-editor-card planner-route-list-card"
            style={
              {
                "--planner-day-soft": selectedDayAccent.soft,
                "--planner-day-border": selectedDayAccent.border,
              } as CSSProperties
            }
          >
            <div className="planner-section-title">
              <h2>{t("planner.optimizedOrder")}</h2>
              <span className="planner-muted">
                {loading
                  ? t("planner.calculating")
                  : isReordering
                    ? t("planner.recalculating")
                    : t("planner.placeCount", { count: displayStopsCount })}
              </span>
            </div>

            {displayStopsCount === 0 && !loading ? (
              <div className="planner-empty">
                <strong>{t("planner.noStops")}</strong>
                <p>{t("planner.noStopsHint")}</p>
              </div>
            ) : (
              <>
                {startPoint ? (
                  <JourneyAnchorCard
                    title={startPoint.name}
                    address={startPoint.address}
                    index="S"
                    showConnector={currentStops.length > 0}
                    moveModeLabel={getSegmentModeLabel(currentRouteSegments[0]?.mode)}
                    moveMinutes={currentRouteSegments[0]?.travelMinutes ?? currentStops[0]?.travelMinutes}
                    accent={selectedDayAccent}
                    label={isCarryOverStart ? t("planner.anchor.carryOver") : t("planner.anchor.start")}
                    statusLabel={isCarryOverStart ? t("planner.anchor.linked") : t("planner.anchor.fixed")}
                    chipLabel={isCarryOverStart ? t("planner.anchor.nextDayStart") : t("planner.anchor.optimizeStart")}
                  />
                ) : null}
                {currentStops.map((stop, index) => {
                  const isLastStop = index === currentStops.length - 1;
                  const hasStartPoint = Boolean(startPoint);
                  const nextSegmentIndex = hasStartPoint ? index + 1 : index;
                  const nextSegment = !isLastStop ? currentRouteSegments[nextSegmentIndex] : undefined;
                  const parkingHint = getParkingHintForStop(
                    index,
                    currentRouteSegments,
                    hasStartPoint,
                  );

                  return (
                    <TimelineStopCard
                      key={stop.id}
                      stop={stop}
                      index={index + 1}
                      last={isLastStop}
                      moveModeLabel={getSegmentModeLabel(nextSegment?.mode)}
                      parkingHint={parkingHint}
                      accent={getDayAccent(stop.dayNumber ?? tripDetail?.selectedDayNumber ?? 1)}
                      onOpenDetail={() => {
                        setSelectedPlaceId(stop.placeId ?? stop.providerPlaceId ?? stop.id);
                        setSelectedPlaceDetail(createPlaceDetailFromStop(stop));
                      }}
                      draggable={currentStops.length > 1 && !isReordering}
                      dragging={draggingStopId === stop.id}
                      dropTarget={dropTargetStopId === stop.id}
                      onDragStart={(dragStop) => {
                        setDraggingStopId(dragStop.id);
                        setDropTargetStopId(dragStop.id);
                      }}
                      onDragOver={(overStop) => {
                        if (!draggingStopId || draggingStopId === overStop.id) {
                          return;
                        }

                        setDropTargetStopId(overStop.id);
                      }}
                      onDrop={handleDropReorder}
                      onDragEnd={() => {
                        setDraggingStopId(null);
                        setDropTargetStopId(null);
                      }}
                    />
                  );
                })}
              </>
            )}
          </article>

          <WeatherPanel
            weather={weather}
            loading={weatherLoading}
            error={weatherError}
            outOfRange={weatherOutOfRange}
            locationName={weatherLocationName}
          />
        </section>

        <div className="planner-main">
          <article className="planner-editor-card planner-vault">
            <div className="planner-section-title">
              <h2>{t("planner.vault.title")}</h2>
              <span className="planner-muted">
                {savedTrips.length > 0 ? t("planner.vault.count", { count: savedTrips.length }) : t("planner.vault.none")}
              </span>
            </div>

            <div className="planner-vault__current">
              <div>
                <span className="planner-vault__caption">{t("planner.vault.viewing")}</span>
                <strong>{currentTripItem?.title ?? tripDetail?.trip.title ?? t("planner.vault.noneSelected")}</strong>
                <p>
                  {currentTripItem
                    ? `${currentTripItem.destination} · ${formatStartDate(currentTripItem.startDate)}`
                    : tripDetail
                      ? t("planner.vault.destDays", { destination: tripDetail.trip.destination, days: tripDetail.trip.days })
                      : t("planner.vault.notLoaded")}
                </p>
              </div>

              <div className="planner-vault__current-actions">
                {currentTripItem ? (
                  <span className="planner-vault__current-badge">{t("planner.vault.viewing")}</span>
                ) : null}
                {tripId ? (
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={handleSaveTrip}
                    disabled={isSaving}
                  >
                    {isSaved ? <Check size={16} /> : <Sparkles size={16} />}
                    {isSaving ? t("planner.vault.saving") : isSaved ? t("planner.vault.update") : t("planner.vault.save")}
                  </button>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              className="planner-vault__toggle"
              onClick={() => setIsVaultOpen((current) => !current)}
              disabled={savedTrips.length === 0}
            >
              <span>{isVaultOpen ? t("planner.vault.closeList") : t("planner.vault.openList")}</span>
              {isVaultOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {savedTrips.length === 0 ? (
              <div className="planner-empty">
                <strong>{t("planner.vault.emptyTitle")}</strong>
                <p>{t("planner.vault.emptyHint")}</p>
              </div>
            ) : null}

            {savedTrips.length > 0 && isVaultOpen ? (
              <div className="planner-vault__panel">
                <div className="planner-vault__stack">
                  {savedTrips.map((item) => {
                    const isCurrent = item.id === tripId;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`planner-vault__row${isCurrent ? " is-current" : ""}`}
                        onClick={() => handleOpenTrip(item.id)}
                      >
                        <div className="planner-vault__row-main">
                          <div className="planner-vault__row-top">
                            <span className="planner-vault__item-badge">
                              <FolderOpen size={14} />
                              {t("planner.vault.saved")}
                            </span>
                            {isCurrent ? (
                              <span className="planner-vault__current-badge">{t("planner.vault.viewing")}</span>
                            ) : null}
                          </div>
                          <strong>{item.title}</strong>
                          <p>
                            {t("planner.vault.itemLine", { destination: item.destination, days: item.days, date: formatStartDate(item.startDate) })}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </article>

          <PlannerCanvas
            stops={currentStops}
            startPoint={startPoint}
            routeSegments={tripDetail?.routeSegments ?? []}
            summary={currentSummary}
            travelRegion={tripDetail?.tripConfig.travelRegion ?? "korea"}
          />
        </div>
      </div>

      <PlaceDetailSheet
        placeId={selectedPlaceId}
        open={Boolean(selectedPlaceId)}
        providedPlace={selectedPlaceDetail}
        onClose={() => {
          setSelectedPlaceId(null);
          setSelectedPlaceDetail(null);
        }}
      />
    </div>
  );
}
