import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The web shows API messages in English through apps/web/src/i18n/serverMessages.ts, keyed by the
// exact Korean text. A message added here without an entry there would reach English users as a
// generic fallback, so every user-facing Korean literal must be listed.
const here = dirname(fileURLToPath(import.meta.url));
const apiSrc = join(here, "..", "src");
const webTable = join(here, "..", "..", "web", "src", "i18n", "serverMessages.ts");

function listJs(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "database" ? [] : listJs(path);
    return path.endsWith(".js") ? [path] : [];
  });
}

const HANGUL = /[가-힣]/;

function apiMessages() {
  const found = new Set();
  const patterns = [
    /message:\s*"([^"]+)"/g, // res.json({ message: "..." })
    /message:\s*[^"?]{0,120}\?\s*"([^"]+)"\s*:\s*"([^"]+)"/g, // message: cond ? "..." : "..."
    /message:\s*[^",]{0,60}\|\|\s*"([^"]+)"/g, // message: error.message || "..."
    /Error\(\s*(?:\d+\s*,\s*)?"([^"]+)"/g, // new Error("...") / httpError(400, "...")
  ];
  for (const file of listJs(apiSrc)) {
    const source = readFileSync(file, "utf8");
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        for (const text of match.slice(1)) {
          if (text && HANGUL.test(text) && !text.includes("${")) found.add(text);
        }
      }
    }
  }
  return found;
}

test("every Korean API message has an English entry in the web table", () => {
  const table = readFileSync(webTable, "utf8");
  const keys = new Set([...table.matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]));
  const messages = apiMessages();

  assert.ok(messages.size > 50, `expected the API's messages, found ${messages.size}`);
  const missing = [...messages].filter((text) => !keys.has(text));
  assert.deepEqual(missing, []);
});

test("every English entry is filled in and free of Korean", () => {
  const table = readFileSync(webTable, "utf8");
  const entries = [...table.matchAll(/^\s*"([^"]+)":\s*"([^"]*)"/gm)];
  assert.ok(entries.length > 50, `expected the table's entries, found ${entries.length}`);
  const bad = entries.filter(([, , english]) => !english.trim() || HANGUL.test(english)).map(([, key]) => key);
  assert.deepEqual(bad, []);
});
