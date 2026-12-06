import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { getPlaceDetail } = await import("../src/modules/places/places.repository.js");

function placeRow(overrides) {
  return {
    id: 7,
    name: "Place",
    category: "c",
    category_key: "activity",
    address: "",
    lat: 1,
    lng: 2,
    region: "r",
    provider: "internal",
    provider_place_id: null,
    phone: null,
    website_url: null,
    provider_url: null,
    opening_hours_json: null,
    source_type: "seed",
    last_synced_at: null,
    ...overrides,
  };
}

test("item2b: toSafeHttpUrl keeps http/https and drops other schemes", async () => {
  const { toSafeHttpUrl } = await import("../src/lib/safeUrl.js");

  assert.equal(toSafeHttpUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(toSafeHttpUrl("  http://example.com  "), "http://example.com");
  for (const value of [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,<script>1</script>",
    "vbscript:x",
    "ftp://example.com",
    "//example.com",
    "example.com",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(toSafeHttpUrl(value), null, String(value));
  }
});

test("review5: toStorableHttpUrl drops over-long URLs instead of truncating", async () => {
  const { toStorableHttpUrl } = await import("../src/lib/safeUrl.js");
  const prefix = "https://example.com/";
  const exact = `${prefix}${"a".repeat(255 - prefix.length)}`;

  assert.equal(toStorableHttpUrl(exact), exact);
  assert.equal(toStorableHttpUrl(`${exact}b`), null);
  assert.equal(toStorableHttpUrl("javascript:alert(1)"), null);
  assert.equal(toStorableHttpUrl(` ${exact} `), exact);
});

test("item2b: getPlaceDetail never returns a non-http website or provider URL", async () => {
  installFakeDb(() => [
    [placeRow({ website_url: "javascript:alert(1)", provider_url: "data:text/html,x" })],
  ]);

  const place = await getPlaceDetail("7");

  assert.equal(place.websiteUrl, "");
  assert.equal(place.providerUrl, "");
});

test("item2b: getPlaceDetail keeps https URLs", async () => {
  installFakeDb(() => [
    [placeRow({ website_url: "https://shop.example/", provider_url: "https://map.example/p" })],
  ]);

  const place = await getPlaceDetail("7");

  assert.equal(place.websiteUrl, "https://shop.example/");
  assert.equal(place.providerUrl, "https://map.example/p");
});
