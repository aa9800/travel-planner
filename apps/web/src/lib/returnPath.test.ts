import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLoginPath, getReturnPath } from "./returnPath.ts";

test("sign-in returns only to a path inside the app", () => {
  assert.equal(getReturnPath("/setup?tripId=1"), "/setup?tripId=1");
  for (const next of [null, "", "https://x.test", "//x.test", "/\\x.test", "/\t/x.test", "setup"]) {
    assert.equal(getReturnPath(next), "/home", String(next));
  }
  assert.equal(buildLoginPath("/setup?a=1"), "/login?next=%2Fsetup%3Fa%3D1");
});
