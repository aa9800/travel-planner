import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSetupTripPayload, createSetupTripForm, getOwnDestination } from "./setupTripForm.ts";

test("loads and submits the existing trip's calendar date until the user changes it", () => {
  const form = createSetupTripForm("New trip", {
    title: "Existing trip",
    destination: "Seoul",
    startDate: "2027-01-04",
    days: 3,
    lunchTime: "12:00",
    dinnerTime: "18:30",
    tags: [],
    travelRegion: "korea",
    startPoint: null,
    endPoint: null,
  });

  assert.equal(buildSetupTripPayload(form, "Seoul").startDate, "2027-01-04");
  assert.equal(buildSetupTripPayload({ ...form, startDate: "2027-01-05" }, "Seoul").startDate, "2027-01-05");
});

test("editing keeps a trip's own destination but not one derived from its places", () => {
  const trip = {
    title: "T", destination: "Hokkaido", startDate: "2027-01-04", days: 1, lunchTime: "12:00", dinnerTime: "18:30",
    tags: [], travelRegion: "japan" as const, startPoint: null, endPoint: null,
  };
  assert.equal(getOwnDestination(trip, [{ name: "Otaru Canal" }]), "Hokkaido");
  const reordered = [{ name: "Sapporo" }, { name: "Otaru Canal" }];
  assert.equal(getOwnDestination({ ...trip, destination: "Otaru Canal" }, reordered), null);
  const long = "가".repeat(130);
  assert.equal(getOwnDestination({ ...trip, destination: long.slice(0, 100) }, [{ name: long }]), null);
});
