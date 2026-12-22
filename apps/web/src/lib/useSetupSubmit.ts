import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "@/i18n/LanguageProvider";
import type { SetupPlannerStop } from "./setupStopForm.ts";
import { clearSetupDraft } from "./setupDraft.ts";
import { buildSetupStopsPayload, findSetupSubmitIssue, type SetupSubmitIssue } from "./setupSubmit.ts";
import { fetchSession } from "./authApi";
import { buildSetupTripPayload, deriveTripDestination, type TripFormState } from "./setupTripForm.ts";
import { getTravelRegionLabel } from "./travelRegion";
import { createTrip, optimizeTrip, updateTrip } from "./tripsApi";

/**
 * [Optimize]: checks the form, saves the trip (a new trip is created once, then updated) and
 * opens the optimized planner.
 */
export function useSetupSubmit({
  editingTripId,
  loadedTripId,
  loadingTrip,
  tripForm,
  stops,
  editingStop,
  pendingStopName,
  startPointQuery,
  ownDestination,
  setOptimizeError,
  onBasicsIssue,
}: {
  editingTripId: string | null;
  loadedTripId: string | null;
  loadingTrip: boolean;
  tripForm: TripFormState;
  stops: readonly SetupPlannerStop[];
  editingStop: boolean;
  pendingStopName: string;
  startPointQuery: string;
  ownDestination: string | null;
  setOptimizeError: (message: string) => void;
  onBasicsIssue: (field: NonNullable<SetupSubmitIssue["field"]>) => void;
}) {
  const t = useT();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  // The trip a new form was saved as, when it is still open because optimizing failed.
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);
  const savedTripId = editingTripId ?? createdTripId;
  const blocked = submitting || loadingTrip || Boolean(editingTripId && editingTripId !== loadedTripId);

  useEffect(() => {
    setCreatedTripId(null);
  }, [editingTripId]);

  async function handleOptimize() {
    if (blocked) return;
    setNeedsLogin(false);
    const issue = findSetupSubmitIssue({
      startDate: tripForm.startDate,
      startPointQuery,
      hasStartPoint: Boolean(tripForm.startPoint),
      editingStop,
      pendingStopName,
      stops,
      days: tripForm.days,
    });
    if (issue) {
      if (issue.field) onBasicsIssue(issue.field);
      setOptimizeError(t(issue.key, issue.params));
      return;
    }

    setSubmitting(true);
    setOptimizeError("");

    try {
      const destination =
        ownDestination ||
        deriveTripDestination(tripForm.startPoint, stops) ||
        getTravelRegionLabel(tripForm.travelRegion);
      const payload = {
        ...buildSetupTripPayload(tripForm, destination),
        stops: buildSetupStopsPayload(stops, tripForm.days, tripForm.transportType),
      };
      const saved = savedTripId
        ? await updateTrip(savedTripId, payload)
        : await createTrip(payload);
      const tripId = saved.trip.trip.id;
      if (!editingTripId) {
        setCreatedTripId(tripId);
        clearSetupDraft();
        // Browser Back from the planner must reopen this trip, not an empty form that makes another.
        window.history.replaceState(window.history.state, "", `/setup?tripId=${tripId}`);
      }

      await optimizeTrip(tripId, 1);
      navigate(`/planner?tripId=${tripId}&day=1`);
    } catch (saveError) {
      setOptimizeError(saveError instanceof Error ? saveError.message : t("setup.saveError"));
      const session = await fetchSession().catch(() => null);
      setNeedsLogin(session?.authenticated === false);
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, blocked, needsLogin, savedTripId, handleOptimize };
}
