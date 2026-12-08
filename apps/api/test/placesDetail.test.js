import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { getPlaceDetail } = await import("../src/modules/places/places.repository.js");

function placeRow(id, sourceType) {
  return {
    id,
    name: `Place ${id}`,
    category: "c",
    category_key: "activity",
    address: `address ${id}`,
    lat: 1,
    lng: 2,
    region: "r",
    provider: "google",
    provider_place_id: "ChIJabc",
    phone: null,
    website_url: null,
    provider_url: null,
    opening_hours_json: null,
    source_type: sourceType,
    last_synced_at: null,
  };
}

// providerRows: rows with provider_place_id 'ChIJabc'; ownedIds: places the viewer's trips use.
function installProviderPlaces(providerRows, { ownedIds = [], viewerUserId = 42 } = {}) {
  return installFakeDb((sql, params) => {
    if (/FROM places\s+WHERE id = \?/.test(sql)) {
      return [[]];
    }
    if (/WHERE provider_place_id = \?/.test(sql)) {
      return [providerRows];
    }
    if (/community_routes/.test(sql)) {
      const placeId = params[0];
      const owned = params.includes(viewerUserId) && ownedIds.includes(placeId);
      return [[{ linked_to_public_route: 0, owned_by_viewer: owned ? 1 : 0 }]];
    }
    return [[]];
  });
}

test("review4: a non-numeric provider id never runs the numeric id query", async () => {
  const calls = installProviderPlaces([placeRow(9, "seed")]);

  const place = await getPlaceDetail("ChIJabc");

  assert.equal(place.id, "9");
  assert.ok(!calls.some((c) => /WHERE id = \?/.test(c.sql)), "id query must not run");
  assert.ok(!calls.some((c) => c.params.some((value) => Number.isNaN(value))), "no NaN bind");
});

test("review4: numeric-looking but unsafe ids go to the provider lookup", async () => {
  for (const placeId of ["0", "-3", "1.5", "99999999999999999999"]) {
    const calls = installProviderPlaces([]);
    await getPlaceDetail(placeId);
    assert.ok(!calls.some((c) => /WHERE id = \?/.test(c.sql)), placeId);
  }
});

test("review4: provider lookup skips a private clone and returns the public row", async () => {
  installProviderPlaces([placeRow(8, "user"), placeRow(9, "seed")]);

  const place = await getPlaceDetail("ChIJabc", null);

  assert.equal(place.id, "9");
});

test("review4: provider lookup returns a private row only to a viewer who may see it", async () => {
  const rows = [placeRow(8, "user"), placeRow(10, "user")];

  installProviderPlaces(rows, { ownedIds: [10] });
  assert.equal((await getPlaceDetail("ChIJabc", 42))?.id, "10");

  installProviderPlaces(rows, { ownedIds: [10] });
  assert.equal(await getPlaceDetail("ChIJabc", null), null);
});

test("review4: a positive integer id still uses the id query", async () => {
  const calls = installFakeDb((sql) => (/WHERE id = \?/.test(sql) ? [[placeRow(7, "seed")]] : [[]]));

  const place = await getPlaceDetail("7");

  assert.equal(place.id, "7");
  assert.deepEqual(calls[0].params, [7]);
});
