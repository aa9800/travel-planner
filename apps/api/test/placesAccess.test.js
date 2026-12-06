import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";
import { listen } from "./helpers/httpApp.js";

const { createApp } = await import("../src/app.js");
const { env } = await import("../src/config/env.js");
const { createUserSession } = await import("../src/modules/auth/session.store.js");

let server;
let ownerCookie;

before(async () => {
  server = await listen(createApp());
  const session = await createUserSession({ id: 42, email: "o@example.com", nickname: "o", provider: "local", status: "active" });
  ownerCookie = `${env.session.cookieName}=${session.id}`;
});

after(async () => {
  await server.close();
});

// sourceType: places.source_type; access: what the visibility query reports for this viewer.
function installPlace({ sourceType, publicRoute = false, ownerUserId = null }) {
  return installFakeDb((sql, params) => {
    if (/FROM places\s+WHERE id = \?/.test(sql)) {
      return [[{
        id: 7, name: "Private home", category: "c", category_key: "activity", address: "secret address",
        lat: 1, lng: 2, region: "r", provider: "internal", provider_place_id: null, phone: "010-0000-0000",
        website_url: null, provider_url: null, opening_hours_json: null, source_type: sourceType, last_synced_at: null,
      }]];
    }
    if (/community_routes/.test(sql)) {
      const viewer = params.find((value, index) => index > 0 && value !== 7);
      return [[{
        linked_to_public_route: publicRoute ? 1 : 0,
        owned_by_viewer: ownerUserId !== null && viewer === ownerUserId ? 1 : 0,
      }]];
    }
    return [[]];
  });
}

async function getPlace(cookie) {
  const response = await fetch(`${server.baseUrl}/api/places/7`, {
    headers: cookie ? { cookie } : {},
  });
  return { status: response.status, body: await response.json() };
}

test("item7: anonymous viewer cannot read a private user-created place", async () => {
  installPlace({ sourceType: "user", ownerUserId: 42 });

  const { status, body } = await getPlace();

  assert.equal(status, 404);
  assert.ok(!JSON.stringify(body).includes("secret address"));
});

test("item7: another logged-in user cannot read a private user-created place", async () => {
  installPlace({ sourceType: "user", ownerUserId: 99 });

  assert.equal((await getPlace(ownerCookie)).status, 404);
});

test("item7: owner can read their own user-created place", async () => {
  installPlace({ sourceType: "user", ownerUserId: 42 });

  const { status, body } = await getPlace(ownerCookie);

  assert.equal(status, 200);
  assert.equal(body.place.address, "secret address");
});

test("item7: anyone can read a user-created place used by a published community route", async () => {
  installPlace({ sourceType: "user", publicRoute: true });

  assert.equal((await getPlace()).status, 200);
});

test("item7: shared reference places (seed, ai-lab) stay public", async () => {
  for (const sourceType of ["seed", "ai-lab"]) {
    installPlace({ sourceType });
    assert.equal((await getPlace()).status, 200, sourceType);
  }
});

test("review3: unknown or empty source types are private unless public route or owner", async () => {
  for (const sourceType of ["", null, "internal", "kakao", "imported", "USER"]) {
    installPlace({ sourceType });
    assert.equal((await getPlace()).status, 404, String(sourceType));

    installPlace({ sourceType, publicRoute: true });
    assert.equal((await getPlace()).status, 200, `${sourceType} on a published route`);

    installPlace({ sourceType, ownerUserId: 42 });
    assert.equal((await getPlace(ownerCookie)).status, 200, `${sourceType} for its owner`);
  }
});

test("review1: a favorites row does not count as owning a place", async () => {
  const { getPlaceAccess } = await import("../src/modules/places/places.repository.js");
  const calls = installFakeDb(() => [[{ linked_to_public_route: 0, owned_by_viewer: 0 }]]);

  await getPlaceAccess(7, 42);

  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].sql, /favorites/);
});

// Answers the save endpoint's queries for place 7; records favorites writes.
function installSavablePlace({ sourceType, publicRoute = false, ownerUserId = null, exists = true }) {
  return installFakeDb((sql, params) => {
    if (/FROM users/.test(sql)) {
      return [[{ id: 42, email: "o@example.com", nickname: "o", provider: "local", status: "active", role: "user" }]];
    }
    if (/FROM places\s+WHERE id = \?/.test(sql)) {
      return exists ? [[{ id: 7, source_type: sourceType }]] : [[]];
    }
    if (/community_routes/.test(sql)) {
      const viewer = params.find((value, index) => index > 0 && value !== 7);
      return [[{
        linked_to_public_route: publicRoute ? 1 : 0,
        owned_by_viewer: ownerUserId !== null && viewer === ownerUserId ? 1 : 0,
      }]];
    }
    return [[]];
  });
}

async function savePlace() {
  const response = await fetch(`${server.baseUrl}/api/community/places/7/save`, {
    method: "POST",
    headers: { cookie: ownerCookie },
  });
  return response.status;
}

test("review1: saving a private place the user cannot view is refused with no write", async () => {
  for (const options of [{ sourceType: "user", ownerUserId: 99 }, { sourceType: "user", exists: false }, { sourceType: "" }]) {
    const calls = installSavablePlace(options);

    assert.equal(await savePlace(), 404, JSON.stringify(options));
    assert.ok(!calls.some((c) => /INSERT INTO favorites/.test(c.sql)), JSON.stringify(options));
  }
});

test("review1: places the user can view can still be saved", async () => {
  for (const options of [{ sourceType: "seed" }, { sourceType: "user", publicRoute: true }, { sourceType: "user", ownerUserId: 42 }]) {
    const calls = installSavablePlace(options);

    assert.equal(await savePlace(), 201, JSON.stringify(options));
    assert.ok(calls.some((c) => /INSERT INTO favorites/.test(c.sql)), JSON.stringify(options));
  }
});
