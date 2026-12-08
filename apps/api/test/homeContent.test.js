import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeDb } from "./helpers/fakeDb.js";

const { getHomeContent } = await import("../src/modules/content/content.repository.js");

test("home: popular routes allow up to six and vary the theme photo per route", async () => {
  const calls = installFakeDb((sql) => {
    if (/FROM community_routes/.test(sql)) {
      return [[16001, 16002, 16003].map((id) => ({
        id, title: `r${id}`, description: "", destination: "d", author: "a",
        like_count: 1, theme: "coast", thumbnail_url: null,
      }))];
    }
    return [[]];
  });

  const content = await getHomeContent();

  const popular = calls.find((c) => /FROM community_routes/.test(c.sql));
  assert.match(popular.sql, /LIMIT 6\b/);
  const images = content.popularDestinations.map((route) => route.imageUrl);
  assert.equal(new Set(images).size, 3, "three coast routes get three different photos");
});
