import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";

const { createId } = await import("../src/lib/id.js");

test("ids made in one burst are unique, increasing and safe integers", () => {
  const ids = Array.from({ length: 20_000 }, () => createId());
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id, index) => Number.isSafeInteger(id) && (index === 0 || id > ids[index - 1])));
});
