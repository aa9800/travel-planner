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
  assert.ok(!inferTravelRegionsFromText("우리나라 다른 나라 최고 여행지").includes("japan"));
  assert.ok(inferTravelRegionsFromText("나라공원 사슴 보러 가요").includes("japan"));
});

test("ai-lab extraction: preserves slash/comma-separated places and chapter endings like 을지로/제주도/우도", () => {
  const names = extractPlaceCandidates(
    "경복궁/덕수궁에 갔다가 경복궁,덕수궁 주변을 걸었어요.",
    "",
    ["01. 을지로", "02. 제주도", "03. 우도", "04. 송도", "05. 삿포로", "06. 하와이", "07. 비에이", "08. 바르셀로나", "09. 대만"],
  ).map((c) => c.rawPlaceName);

  for (const expected of [
    "을지로",
    "제주도",
    "우도",
    "송도",
    "삿포로",
    "하와이",
    "비에이",
    "바르셀로나",
    "대만",
    "경복궁",
    "덕수궁",
  ]) {
    assert.ok(names.includes(expected), `expected "${expected}" in ${JSON.stringify(names)}`);
  }
  assert.ok(!names.includes("경복궁덕수궁"), `must not merge comma-separated places: ${JSON.stringify(names)}`);
});

test("ai-lab extraction: parseVttTranscript keeps cue lines starting with NOTE, STYLE, or REGION", () => {
  const vtt = `WEBVTT
Kind: captions

NOTE header comment that should be ignored

STYLE
::cue { color: white; }

00:00:01.000 --> 00:00:04.000
NOTE the Golden Gate Bridge

00:00:05.000 --> 00:00:08.000
STYLE district walk
REGION overview
`;
  const text = parseVttTranscript(vtt);
  assert.equal(text, "NOTE the Golden Gate Bridge STYLE district walk REGION overview");
});

test("ai-lab extraction: blocks adnominal modifiers before generic suffixes and keeps proper landmarks", () => {
  const adnominalText = "작은 카페와 동네 카페, 거기 있는 카페랑 어제 갔던 시장에 다녀왔어요.";
  assert.deepEqual(extractPlaceCandidates(adnominalText, "", []), []);

  const emptyText = "오늘은 날씨가 참 맑고 바람이 시원해서 기분이 좋았어요.";
  assert.deepEqual(extractPlaceCandidates(emptyText, "", []), []);

  const landmarks = extractPlaceCandidates("비자림과 연무장길, 가로수길을 걸었어요. 숲길과 시장이 좋았어요.", "", []).map(
    (c) => c.rawPlaceName,
  );
  assert.ok(landmarks.includes("비자림"));
  assert.ok(landmarks.includes("연무장길"));
  assert.ok(landmarks.includes("가로수길"));
  assert.ok(!landmarks.includes("숲길"));
  assert.ok(!landmarks.includes("시장"));
});

test("ai-lab extraction F5: splits middle-dot delimiters in transcript/chapters and strips particles only after recognized places", () => {
  const transcriptNames = extractPlaceCandidates("경복궁·덕수궁·을지로·비자림에 갔어요.", "", []).map(
    (c) => c.rawPlaceName,
  );
  assert.ok(!transcriptNames.some((name) => name.includes("·")));
  assert.ok(transcriptNames.includes("경복궁"));
  assert.ok(transcriptNames.includes("덕수궁"));
  assert.ok(transcriptNames.includes("비자림"));

  const dotChapterNames = extractPlaceCandidates("", "", ["경복궁·덕수궁·을지로·비자림"]).map(
    (c) => c.rawPlaceName,
  );
  assert.deepEqual(dotChapterNames, ["경복궁", "덕수궁", "을지로", "비자림"]);

  const particleChapterNames = extractPlaceCandidates("", "", [
    "경복궁을,덕수궁은,을지로,비자림은",
  ]).map((c) => c.rawPlaceName);
  assert.deepEqual(particleChapterNames, ["경복궁", "덕수궁", "을지로", "비자림"]);
  assert.ok(!particleChapterNames.includes("을지"));
});

test("ai-lab extraction G7: strips single-char topic/object/location particles from non-suffix chapter place names while preserving endings", () => {
  const names = extractPlaceCandidates("", "", [
    "01. 성수는",
    "02. 을지로는",
    "03. 홍대를",
    "04. 명동은",
    "05. 성수에",
    "06. 북촌한옥마을",
    "07. 을지로",
    "08. 제주도",
    "09. 우도",
  ]).map((c) => c.rawPlaceName);

  assert.deepEqual(names, [
    "성수",
    "을지로",
    "홍대",
    "명동",
    "북촌한옥마을",
    "제주도",
    "우도",
  ]);
});
