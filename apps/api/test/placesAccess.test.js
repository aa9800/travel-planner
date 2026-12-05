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
