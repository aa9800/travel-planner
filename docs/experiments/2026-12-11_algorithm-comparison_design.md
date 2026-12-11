# Experiment design: old vs new route optimizer and subtitle place extraction

Status: design, frozen when the first run starts. Date: 2026-12-11.

## Question

The route optimizer (`apps/api/src/modules/trips/trips.optimizer.js`) and the rule-based subtitle place
extractor (`apps/api/src/modules/ai-lab/aiLab.service.js`) were reworked on 2026-12-06/07 (commits
`e33e5be`, `07e9cd1` and later fixes). Does the current code (`HEAD` of `feat/tripflow-ui`) do measurably
better than the code just before the rework (commit `3888e7d` = `e33e5be^`)?

- Old: `3888e7d`. New: current `HEAD` (the commit is recorded in the result file).
- Each version runs from its own checkout (`git worktree` of the old commit, with the shared
  `node_modules`), so imports and helpers match what shipped at that commit.

## Part A: route optimizer

### Hypotheses (pre-registered)

- A1 (main): over all generated trips, the new optimizer's total route length is shorter than the old one's.
  Pass: median paired relative change (new - old) / old <= -3% **and** one-sided Wilcoxon signed-rank
  p < 0.05.
- A2 (no regressions): the new route is no more than 1% longer than the old route in at least 90% of trips.
- A3 (day balance): the standard deviation of stops per day is not worse with the new code in the median trip
  (median paired difference <= 0).
- Runtime is reported (median, p95 per trip). There is no pass bar for it.

### Data

The local database has only 17 trips with 4 to 9 stops each, which is too small to separate the two
versions. So trips are generated with a fixed seed (`seed = 20261211`):

- Place pool: the 45 Seoul places with coordinates that are already in the local `places` table.
- Grid: stops per trip in {6, 9, 12, 16, 20} x days in {1, 2, 3} x transport in {car, subway, walk}
  = 45 cells, 5 trips per cell = **225 trips**. Cells where stops < 2 x days are not generated (none
  here).
- In each trip the stops are sampled without replacement from the pool and put in a random order
  (seeded shuffle), spread round-robin over the days. Half of the trips (alternating) get a start point
  (lodging) taken from the pool and stored in `theme_json.startPoint`. Region is `korea`.
- No manual order is passed, so both versions take their automatic day redistribution path
  (`shouldAutoDistribute`).

### Procedure

1. Create a separate database `travel_bench` in the local MySQL (the app database `travel` is not
   touched) with the current schema (the same SQL files that compose applies). Insert one benchmark user,
   the pool places and the 225 trips. Dump this as the snapshot.
2. For each version, restore the snapshot, then call that version's exported
   `optimizeTripRoute(userId, tripId)` for every trip, in the same order, in one Node process with
   `TRIPFLOW_SKIP_DOTENV=1`, `MYSQL_DATABASE=travel_bench`, and no map or Gemini keys set, so no external
   API is called and route legs use each version's built-in straight-line estimates.
3. After each version's run, read back every trip's stops (day number, stop order, place coordinates) from
   the database.
4. Score both outputs with one evaluator that belongs to neither version: route length = sum over days of
   Haversine distances between consecutive stops, starting from the start point when there is one (the
   start point is also the day's end when the version returns to it; the evaluator uses the same rule for
   both versions: start -> stops, no return leg).
5. If the old schema lacks a column the old code needs, or a version throws, the trip is recorded as a
   failure for that version and reported; it is not silently dropped. Trips that fail in either version are
   excluded from the paired statistics and counted separately.

### Secondary check: ordering quality given the day assignment

For days with at most 9 stops, compute the exact shortest open path (brute force over permutations, start
point fixed when present) for the stops that the version itself put on that day, and report each version's
gap to that optimum (median, p90). This separates "better ordering inside a day" from "different day
assignment".

### Controls (Part A)

- Input-order control: the route length of the generated input order (before any optimizer runs) is scored
  with the same evaluator. Both versions should beat it; if either does not, the harness or the call is
  suspected before any comparison is reported.
- A/A control: the new version is run a second time on a fresh restore of the snapshot. Route lengths must
  be identical (the optimizer has no randomness); any difference means the comparison is not reproducible
  and is reported before results.
- Margins: minimum meaningful difference 3% median route length (A1); non-inferiority margin 1% per trip
  (A2).

## Part B: subtitle place extraction (rule-based path only)

### Hypotheses (pre-registered)

- B1 (main): macro-averaged F1 of extracted place candidates against a reference list is higher with the
  new code by at least 0.05.
- B2: recall improves (new - old > 0) on at least 7 of the 10 videos.
- Precision is reported per video with no pass bar.

### Data

- 10 videos, chosen by a fixed rule before any extraction is run: for each of the queries
  "서울 여행 브이로그", "부산 여행 브이로그", "제주도 여행 브이로그" (Korean captions) and
  "Tokyo travel vlog", "Osaka travel guide" (English captions), the first 2 search results that are 5 to 40
  minutes long, have captions in the query's language (manual or automatic), and are not the two videos
  already used in the README screenshots (`dH9dGpSD8kQ`, `0nTO4zSEpOs`). Video ids and titles are recorded.
- Captions are fetched once with `yt-dlp` as `json3` (the format both versions prefer and both can parse)
  and stored outside the repo. Each version parses the same file with its own `parseJson3Transcript` and
  runs its own `extractPlaceCandidates(transcript, title, chapters)` (chapters from the same `yt-dlp`
  metadata). Old functions that are not exported are reached by appending an `export` line to a copy of the
  old file in the old checkout; nothing else in it changes.
- Gemini and map verification are **not** used (no keys). The comparison covers the rule-based extractor and
  its transcript parsing only, not the place verification step of the app.

### Reference list

- For each video, a separate subagent (Claude Sonnet, which never sees either version's output) reads the
  title, chapters and full transcript and lists every specific, mappable place mentioned: attractions,
  shops, restaurants, cafés, markets, stations, parks, beaches, named streets and neighbourhoods.
  City, province and country names are excluded. The labeling prompt is saved with the results.
- I spot-check 2 videos' lists against the transcript before scoring and record any corrections; the list
  is frozen before scoring.

### Scoring

- Normalise names: lowercase, remove spaces and punctuation, strip a trailing Korean particle
  (은/는/이/가/을/를/에/에서/으로/로/도/의).
- A candidate matches a reference item when the normalised strings are equal, or when one contains the
  other and the shorter one has at least 3 characters (Korean) or 4 characters (Latin). Each reference
  item can be matched once; each candidate counts once.
- Precision = matched candidates / candidates; recall = matched reference items / reference items; F1 per
  video, then macro average. Both the lenient rule above and exact-match-only are reported; the hypotheses
  use the lenient rule.

### Controls (Part B)

- A/A control: each version is run twice on the same files; candidate lists must be identical.
- Sensitivity: exact-match scoring (no containment rule) is reported next to the lenient rule, so a gain that
  exists only under the lenient rule is visible.
- Margin: minimum meaningful difference 0.05 macro F1 (B1).

## Analysis

- Paired comparisons per trip / per video. Wilcoxon signed-rank (one-sided, normal approximation with tie
  correction for n >= 20; exact for the 10 videos) implemented in the harness. Effect sizes: median paired
  difference with a bootstrap 95% CI (2,000 resamples, seed fixed).
- Results by cell (stops x days x transport) are reported to show where any difference comes from.

## Threats and limits

- Synthetic trips from one city's 45 places; real trips may be smaller or clustered differently.
- Haversine distance is not road or transit distance; both versions are scored the same way, but a version
  that models transit time better may look worse on pure distance. Days with walk clustering or
  mode-specific speeds may optimise travel time rather than distance; the result report states this.
- The new code may keep the existing (input) order when its own result is longer; the old code may not. This
  is part of the behaviour under test, not a confound.
- The old extractor truncates title + transcript at 20,000 characters; this is part of its behaviour and is
  counted as such.
- Reference lists come from one model annotator plus a spot check, not several human annotators; the match
  rule is lenient and could favour longer candidate lists, which is why precision is reported alongside.
- 10 videos is a small sample; B results are reported as indicative.
- The new code's author (agy) may have tuned the extractor on the Seoul and Tokyo screenshot videos; those
  two are excluded.

## Outputs

- Scripts and raw results: outside the repo under the session scratchpad, plus a copy of the harness and the
  summary table committed under `docs/experiments/` with the result report.
- Result report: `docs/experiments/2026-12-11_algorithm-comparison_result.md`, final only after the result
  review.
