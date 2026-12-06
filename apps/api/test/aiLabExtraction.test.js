import "./helpers/testEnv.js";
import assert from "node:assert/strict";
import { test } from "node:test";

const {
  extractPlaceCandidates,
  parseVttTranscript,
  inferTravelRegionsFromText,
} = await import("../src/modules/ai-lab/aiLab.service.js");

test("ai-lab extraction: blocks false-positive Korean nouns and verb-suffixed words", () => {
  const noisyTranscript =
    "이번 여행에서 가능성과 감성, 예산을 고려해서 이동 거리를 줄였어요. " +
    "역할이 크고 성공적인 여행이었는지 궁금해서 섬세한 일정을 짰고 산책했어요. " +
    "먹거리와 볼거리도 많고 오늘 정말 예쁜 카페에 갔어요. 지역마다 특성이 달라요.";

  const candidates = extractPlaceCandidates(noisyTranscript, "여행 팁 총정리", []);
  const names = candidates.map((c) => c.rawPlaceName);

  for (const forbidden of [
    "가능성",
    "감성",
    "예산",
    "이동 거리",
    "역할이",
    "성공적인",
    "궁금해서",
    "섬세한",
    "산책했어요",
    "먹거리",
    "볼거리",
    "카페",
    "지역",
    "특성",
  ]) {
    assert.ok(!names.includes(forbidden), `expected "${forbidden}" not to be extracted, got ${JSON.stringify(names)}`);
  }
});

test("ai-lab extraction: extracts Korean and English places cleanly without particles or filler prefixes", () => {
  const transcript =
    "먼저 함덕해수욕장에 가고, 다음은 성산일출봉으로 갑니다. " +
    "좋았어요 황리단길에서 커피 마시고 남산타워까지 올라갔어요. " +
    "경복궁에 들렀다가 동백섬을 걷고 수원화성에 갔어요. " +
    "설악산과 여수해상케이블카도 추천해요. " +
    "Then we visited Santa Monica Pier and Griffith Observatory, followed by Shikisai no Oka and Palace of Versailles.";

  const names = extractPlaceCandidates(transcript, "", []).map((c) => c.rawPlaceName);

  for (const expected of [
    "함덕해수욕장",
    "성산일출봉",
    "황리단길",
    "남산타워",
    "경복궁",
    "동백섬",
    "수원화성",
    "설악산",
    "여수해상케이블카",
    "Santa Monica Pier",
    "Griffith Observatory",
    "Shikisai no Oka",
    "Palace of Versailles",
  ]) {
    assert.ok(names.includes(expected), `expected "${expected}" in ${JSON.stringify(names)}`);
  }
});

test("ai-lab extraction: cleans chapter numbering/tags, prioritizes chapters, and skips non-place chapters", () => {
  const chapters = [
    "인트로",
    "01. 함덕해수욕장",
    "[Day 1] 성산일출봉까지",
    "여행 팁",
    "Outro",
  ];
  const candidates = extractPlaceCandidates("함덕해수욕장에 갔다가 비자림에 갔어요.", "", chapters);
  const names = candidates.map((c) => c.rawPlaceName);

  assert.equal(candidates[0].rawPlaceName, "함덕해수욕장");
  assert.equal(candidates[0].confidenceScore, 0.9);
  assert.ok(names.includes("성산일출봉"));
  assert.ok(names.includes("비자림"));
  assert.ok(!names.includes("인트로"));
  assert.ok(!names.includes("여행 팁"));
  assert.ok(!names.includes("Outro"));
});

test("ai-lab extraction: parseVttTranscript strips headers, timestamps, tags, and duplicate lines", () => {
  const vtt = `WEBVTT
Kind: captions
Language: ko

00:00:01.000 --> 00:00:03.000
<c>함덕해수욕장에</c> 도착했습니다

00:00:03.000 --> 00:00:05.000
함덕해수욕장에 도착했습니다

00:00:05.500 --> 00:00:08.000
성산일출봉으로 이동합니다
`;
  const text = parseVttTranscript(vtt);
  assert.equal(text, "함덕해수욕장에 도착했습니다 성산일출봉으로 이동합니다");
});

test("ai-lab extraction: inferTravelRegionsFromText avoids 'la' substring false positives", () => {
  assert.deepEqual(inferTravelRegionsFromText("travel place island relax"), []);
  assert.ok(inferTravelRegionsFromText("LA coastal drive").includes("america"));
  assert.ok(inferTravelRegionsFromText("홋카이도 비에이 후라노").includes("japan"));
});
