import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { getDbPool } from "../src/database/mysql.js";
import { installFakeDb } from "./helpers/fakeDb.js";

const { createCommunityRouteComment, publishCommunityRoute, toggleCommunityRouteLike } = await import(
  "../src/modules/community/community.repository.js"
);

const isWrite = (call) => /^\s*(INSERT|UPDATE|DELETE)/.test(call.sql);

test("a blank comment is refused without taking a database connection", async () => {
  installFakeDb(() => [[]]);
  let taken = 0;
  getDbPool().getConnection = async () => {
    taken += 1;
    throw new Error("no connection should be taken");
  };

  await assert.rejects(createCommunityRouteComment(1, "5", "   "), (error) => error.status === 400);
  assert.equal(taken, 0);
});

test("sharing again cannot bring back a post an admin hid", async () => {
  const calls = installFakeDb((sql) => {
    if (/FROM trips/.test(sql)) return [[{ id: 9, title: "T", destination: "D" }]];
    if (/FROM community_routes/.test(sql)) return [[{ id: 5, status: "hidden" }]];
    return [[]];
  });

  await assert.rejects(publishCommunityRoute(1, { tripId: 9, title: "T" }), (error) => error.status === 403);
  assert.ok(!calls.some(isWrite));
  assert.equal(calls.at(-1).sql, "ROLLBACK");
});

test("liking a missing or hidden route writes nothing", async () => {
  const calls = installFakeDb(() => [[]]);

  assert.equal(await toggleCommunityRouteLike(1, "5"), null);
  assert.match(calls.find((call) => /FROM community_routes/.test(call.sql)).sql, /status = 'published'/);
  assert.ok(!calls.some(isWrite));
});
