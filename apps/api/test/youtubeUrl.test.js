import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildYtDlpArgs,
  extractYouTubeVideoId,
  toCanonicalYouTubeUrl,
} from "../src/modules/ai-lab/youtubeUrl.js";

const ID = "dQw4w9WgXcQ";

test("item1: accepts allowlisted YouTube hosts and path forms", () => {
  const accepted = [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=10s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
  ];

  for (const url of accepted) {
    assert.equal(extractYouTubeVideoId(url), ID, url);
  }
});

test("item1: rejects look-alike hosts, bad ids and non-http schemes", () => {
  const rejected = [
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://evilyoutube.com/watch?v=${ID}`,
    `https://youtu.be.evil.example/${ID}`,
    `https://notyoutu.be/${ID}`,
    `https://127.0.0.1/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=--exec=calc`,
    `https://www.youtube.com/watch?v=${ID}x`,
    `https://youtu.be/${ID}/extra`,
    `ftp://www.youtube.com/watch?v=${ID}`,
    `file:///etc/passwd`,
    `https://user:pass@www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com:8443/watch?v=${ID}`,
    "--exec=calc",
    "",
  ];

  for (const url of rejected) {
    assert.equal(extractYouTubeVideoId(url), "", url);
  }
});

test("item1: yt-dlp gets only a rebuilt canonical URL after --", () => {
  const videoId = extractYouTubeVideoId(`https://youtu.be/${ID}?list=x`);
  const args = buildYtDlpArgs(videoId);
  const canonical = `https://www.youtube.com/watch?v=${ID}`;

  assert.equal(toCanonicalYouTubeUrl(ID), canonical);
  assert.deepEqual(args.slice(-2), ["--", canonical]);
  assert.ok(!args.some((arg) => arg.includes("list=")));
  assert.throws(() => buildYtDlpArgs("--exec=calc"));
});
