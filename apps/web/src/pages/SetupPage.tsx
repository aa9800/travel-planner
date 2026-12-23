import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { translate, useT } from "@/i18n/LanguageProvider";
import { PageHeader } from "@/components/PageHeader";
import { PlaceDetailSheet } from "@/components/places/PlaceDetailSheet";
import { PlaceSearchPanel } from "@/components/setup/PlaceSearchPanel";
import { SetupStartPointCard } from "@/components/setup/SetupStartPointCard";
import { SetupStopEditor } from "@/components/setup/SetupStopEditor";
import { SetupStopList } from "@/components/setup/SetupStopList";
import { SetupTripBasics } from "@/components/setup/SetupTripBasics";
import { fetchPlaceDetailsByRegion, type PlaceSuggestion } from "@/lib/mapProvider";
import type { PlaceDetail } from "@/lib/placesApi";
import { buildLoginPath } from "@/lib/returnPath";
import { readSetupDraft, writeSetupDraft } from "@/lib/setupDraft";
import { getSetupDayGroups, getStopOrderInDay } from "@/lib/setupStopGroups";
import {
  createDefaultStopForm,
  mapFormFromStop,
  withSearchQuery,
  withSelectedPlace,
  type SetupPlannerStop,
  type StopFormState,
} from "@/lib/setupStopForm";
import { createLocalPlaceDetailFromForm, mapStopPreview } from "@/lib/setupStopPreview";
import { applyStopSchedule, findStopMissingReservationTime, stopDayChange } from "@/lib/setupStopSchedule";
import { createSetupTripForm } from "@/lib/setupTripForm";
import { getStopDisplayDay } from "@/lib/stopDaySelection";
import { useCommunityPlaceInjection } from "@/lib/useCommunityPlaceInjection";
import { useJourneyPointSearch } from "@/lib/useJourneyPointSearch";
import { usePlaceSuggestions } from "@/lib/usePlaceSuggestions";
import { useSetupSubmit } from "@/lib/useSetupSubmit";
import { useSetupTripLoader } from "@/lib/useSetupTripLoader";

export function SetupPage() {
  const t = useT();
  const [searchParams] = useSearchParams();
  const editingTripId = searchParams.get("tripId");
  const isEditMode = Boolean(editingTripId);
  const [initialDraft] = useState(() => (editingTripId ? null : readSetupDraft()));
  const [tripForm, setTripForm] = useState(
    () => initialDraft?.tripForm ?? createSetupTripForm(translate("setup.defaultTitle")),
  );
  const [stopForm, setStopForm] = useState<StopFormState>(createDefaultStopForm());
  const [plannedStops, setPlannedStops] = useState<SetupPlannerStop[]>(initialDraft?.stops ?? []);
  const [ownDestination, setOwnDestination] = useState<string | null>(null);
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [showTripBasics, setShowTripBasics] = useState(!editingTripId);
  const [expandedDays, setExpandedDays] = useState(new Map<number | undefined, boolean>());
  const startDateInput = useRef<HTMLInputElement>(null);
  const stopEditor = useRef<HTMLElement>(null);
  // Bumped whenever the form moves on, so a slow place lookup cannot fill a different stop.
  const placeSelection = useRef(0);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedPlaceDetail, setSelectedPlaceDetail] = useState<PlaceDetail | null>(null);
  const [error, setError] = useState("");
  const [optimizeError, setOptimizeError] = useState("");
  // The bar shows one message: a new one replaces an older optimize error.
  function showError(message: string) {
    setError(message);
    if (message) setOptimizeError("");
  }

  const journey = useJourneyPointSearch(
    tripForm.travelRegion,
    (startPoint) => setTripForm((current) => ({ ...current, startPoint })),
    showError,
  );
  const search = usePlaceSuggestions(
    stopForm.placeId || stopForm.address ? "" : stopForm.name,
    tripForm.travelRegion,
    tripForm.startPoint,
    showError,
  );
  const { savedSegments, unscheduledIds, loadingTrip, loadedTripId } = useSetupTripLoader({
    editingTripId,
    onStart: (tripId) => {
      setShowTripBasics(!tripId);
      setExpandedDays(new Map());
      setOwnDestination(null);
      placeSelection.current += 1;
      if (tripId) return;
      const draft = readSetupDraft();
      setTripForm(draft?.tripForm ?? createSetupTripForm(translate("setup.defaultTitle")));
      setStopForm(createDefaultStopForm());
      setPlannedStops(draft?.stops ?? []);
      journey.showPoint(draft?.tripForm.startPoint?.name ?? "");
    },
    onLoaded: (trip) => {
      setTripForm(trip.tripForm);
      setPlannedStops(trip.stops);
      setStopForm(createDefaultStopForm());
      setOwnDestination(trip.ownDestination);
      journey.showPoint(trip.startPointName);
    },
    setError: showError,
  });
  useCommunityPlaceInjection({
    editingTripId,
    loadedTripId,
    days: tripForm.days,
    transportType: tripForm.transportType,
    setPlannedStops,
  });

  const dayNumbers = Array.from({ length: tripForm.days }, (_, index) => index + 1);
  const dayGroups = useMemo(
    () => getSetupDayGroups(plannedStops, tripForm.days),
    [plannedStops, tripForm.days],
  );
  const sortedStops = dayGroups.flatMap(({ stops }) => stops);

  const { submitting, blocked, needsLogin, savedTripId, handleOptimize } = useSetupSubmit({
    editingTripId,
    loadedTripId,
    loadingTrip,
    tripForm,
    stops: sortedStops,
    editingStop: Boolean(editingStopId),
    pendingStopName: stopForm.name,
    startPointQuery: journey.query,
    ownDestination,
    setOptimizeError,
    onBasicsIssue: (field) => {
      setShowTripBasics(true);
      if (field === "startDate") requestAnimationFrame(() => startDateInput.current?.focus());
    },
  });
  useEffect(() => {
    if (!savedTripId) writeSetupDraft({ tripForm, stops: plannedStops }, createSetupTripForm(translate("setup.defaultTitle")));
  }, [savedTripId, tripForm, plannedStops]);

  function setDayExpanded(day: number | undefined, expanded: boolean) {
    setExpandedDays((current) => new Map(current).set(day, expanded));
  }

  function handleAddOrUpdateStop() {
    if (!stopForm.name.trim()) {
      showError(t("setup.nameRequired"));
      return;
    }
    if (findStopMissingReservationTime([stopForm])) {
      showError(t("setup.reservationTimeRequired", { name: stopForm.name.trim() }));
      return;
    }

    setError("");
    placeSelection.current += 1;

    if (editingStopId) {
      setPlannedStops((current) =>
        current.map((stop, index) =>
          stop.id === editingStopId
            ? mapStopPreview(
                stopForm,
                tripForm.transportType,
                index,
                getStopOrderInDay(current, stopForm, tripForm.days, editingStopId),
                editingStopId,
              )
            : stop,
        ),
      );
      setEditingStopId(null);
    } else {
      setPlannedStops((current) => [
        ...current,
        mapStopPreview(
          stopForm,
          tripForm.transportType,
          current.length,
          getStopOrderInDay(current, stopForm, tripForm.days),
        ),
      ]);
    }

    setDayExpanded(getStopDisplayDay(stopForm, tripForm.days), true);
    setStopForm(createDefaultStopForm());
    setOptimizeError("");
    search.clearSuggestions();
  }

  async function handleSelectSuggestion(suggestion: PlaceSuggestion) {
    const selection = ++placeSelection.current;
    try {
      const details = await fetchPlaceDetailsByRegion(tripForm.travelRegion, suggestion.placeId);
      if (selection !== placeSelection.current) return;

      setStopForm((current) => withSelectedPlace(current, details, suggestion));
      search.clearSuggestions();
      setError("");
    } catch (selectError) {
      if (selection !== placeSelection.current) return;
      showError(selectError instanceof Error ? selectError.message : t("setup.selectError"));
    }
  }

  function handleEditStop(stop: SetupPlannerStop) {
    placeSelection.current += 1;
    setEditingStopId(stop.id);
    setStopForm(mapFormFromStop(stop));
    search.clearSuggestions();
    setError("");
    stopEditor.current?.focus({ preventScroll: true });
    stopEditor.current?.scrollIntoView({ block: "nearest" });
  }

  function handleDeleteStop(stop: SetupPlannerStop) {
    setPlannedStops((current) => current.filter((item) => item.id !== stop.id));

    if (editingStopId === stop.id) {
      placeSelection.current += 1;
      setEditingStopId(null);
      setStopForm(createDefaultStopForm());
    }
  }

  function handleResetStopForm() {
    placeSelection.current += 1;
    setEditingStopId(null);
    setStopForm(createDefaultStopForm());
    search.clearSuggestions();
    setOptimizeError("");
  }

  function handleStopScheduleChange(stop: SetupPlannerStop, change: ReturnType<typeof stopDayChange>) {
    setPlannedStops((current) => applyStopSchedule(current, stop.id, change, tripForm.days));
    setDayExpanded(getStopDisplayDay({ ...stop, ...change }, tripForm.days), true);
    if (editingStopId === stop.id) {
      setStopForm((current) => ({ ...current, ...change }));
    }
    setOptimizeError("");
  }

  function handleStopTimeChange(stop: SetupPlannerStop, time: string) {
    setPlannedStops((current) => current.map((item) => item.id === stop.id ? { ...item, time } : item));
    if (editingStopId === stop.id) {
      setStopForm((current) => ({ ...current, time }));
    }
    setOptimizeError("");
  }

  return (
    <div className="single-column-page setup-page">
      <PageHeader
        eyebrow={isEditMode ? t("setup.eyebrowEdit") : t("setup.eyebrowNew")}
        title={isEditMode ? t("setup.titleEdit") : t("setup.titleNew")}
        description={
          isEditMode
            ? t("setup.descEdit")
            : t("setup.descNew")
        }
      />

      <div className="setup-builder">
        <SetupTripBasics
          tripForm={tripForm}
          setTripForm={setTripForm}
          isEditMode={isEditMode}
          expanded={showTripBasics}
          showSummary={!showTripBasics && loadedTripId === editingTripId && !loadingTrip}
          onToggle={() => setShowTripBasics((current) => !current)}
          onRegionChange={(travelRegion) => {
            placeSelection.current += 1;
            setOwnDestination(null);
            setTripForm((current) => ({ ...current, travelRegion }));
            search.clearSuggestions();
            journey.clearSuggestions();
            setError("");
          }}
          startDateInput={startDateInput}
          startPointCard={<SetupStartPointCard tripForm={tripForm} journey={journey} />}
        />

        <div className="setup-builder__grid">
          <SetupStopEditor
            sectionRef={stopEditor}
            editing={Boolean(editingStopId)}
            stopForm={stopForm}
            setStopForm={setStopForm}
            dayNumbers={dayNumbers}
            onCancel={handleResetStopForm}
            onSubmit={handleAddOrUpdateStop}
            searchPanel={
              <PlaceSearchPanel
                stopForm={stopForm}
                setStopForm={setStopForm}
                region={tripForm.travelRegion}
                search={search}
                onQueryChange={(name) => {
                  placeSelection.current += 1;
                  setError("");
                  setStopForm((current) => withSearchQuery(current, name));
                }}
                onSelectSuggestion={handleSelectSuggestion}
                onOpenDetail={() => {
                  setSelectedPlaceId(stopForm.placeId);
                  setSelectedPlaceDetail(createLocalPlaceDetailFromForm(stopForm));
                }}
              />
            }
          />

          <SetupStopList
            loadingTrip={loadingTrip}
            startPoint={tripForm.startPoint}
            dayGroups={dayGroups}
            stopCount={sortedStops.length}
            expandedDays={expandedDays}
            savedSegments={savedSegments}
            unscheduledIds={unscheduledIds}
            editingStopId={editingStopId}
            dayNumbers={dayNumbers}
            onDayExpandedChange={setDayExpanded}
            onEdit={handleEditStop}
            onDelete={handleDeleteStop}
            onScheduleChange={handleStopScheduleChange}
            onTimeChange={handleStopTimeChange}
          />
        </div>
        <div className="setup-builder__footer">
          {/* The bar is always on screen, unlike the top of this long page. */}
          {optimizeError || error ? (
            <p className="form-feedback form-feedback--error" role="alert">{optimizeError || error}</p>
          ) : null}
          {optimizeError && needsLogin ? (
            // A saved trip's edits live only in this tab, so signing in happens in another one.
            <Link
              to={buildLoginPath(savedTripId ? "/home" : "/setup")}
              target={savedTripId ? "_blank" : undefined}
              className="button button--secondary"
            >
              {t("nav.login")}
            </Link>
          ) : null}
          <p className="planner-field__hint">{t("setup.optimizeHint")}</p>
          <button
            type="button"
            className="button button--primary"
            onClick={handleOptimize}
            disabled={blocked}
          >
            {t(submitting ? "setup.optimizing" : "setup.optimize")}
            <ArrowRight size={16} />
          </button>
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
