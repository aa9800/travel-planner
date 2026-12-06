import assert from "node:assert/strict";
import { test } from "node:test";

test("review6: db tools keep a password's surrounding spaces and treat blank values as unset", async () => {
  const saved = { password: process.env.MYSQL_PASSWORD, user: process.env.MYSQL_USER };
  try {
    process.env.MYSQL_PASSWORD = "  pass word  ";
    process.env.MYSQL_USER = "   ";
    const { dbConfig } = await import(`../../../tools/db-config.mjs?case=${Date.now()}`);
    assert.equal(dbConfig.password, "  pass word  ");
    assert.equal(dbConfig.user, "travel");
  } finally {
    for (const [key, value] of [["MYSQL_PASSWORD", saved.password], ["MYSQL_USER", saved.user]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
