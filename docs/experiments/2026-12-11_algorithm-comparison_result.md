# Result: old vs new route optimizer and subtitle place extraction

Status: draft, before the result review. Design: `2026-12-11_algorithm-comparison_design.md` (frozen at
`d3be10c`). Harness, summaries and reference lists: `2026-12-11_algorithm-comparison/`.
Old code `3888e7d`, new code `d3be10c` (optimizer and extractor unchanged since `fb0f12b`). Run 2026-12-11.

## Summary

| | Pre-registered test | Result | Verdict |
|---|---|---|---|
| A1 | Median route length change <= -3%, CI and Wilcoxon | median 0.0% (127 of 306 ties), total -4.8%, Wilcoxon p = 1e-11 | **fail** |
| A2 | r <= +1% in >= 90% of trips and p95 <= +5% | 85.0% of trips, p95 +14.1%, max +66.3% | **fail** |
| A3 | Multi-day balance not worse (median <= 0, worse share <= 25%) | median 0, worse 0%, better 47% | pass |
| B1 | Mean F1 gain >= 0.05, 95% CI above 0 | +0.183 (CI +0.111 to +0.266) | **pass** |
| B2 | Recall higher on >= 7 of 10 videos | 10 of 10 | met |

In short: the new extractor finds clearly more of the places a video mentions; the new optimizer's routes
are not shorter in the typical trip by straight-line distance, are much shorter on 3-day trips, never make
an already sensible plan longer, and balance days better, at the cost of longer routes in some 2-day trips.

## Part A: route optimizer

306 planned trips, 306 valid for both versions (validity gate passed). A/A control: the second new run was
identical in all 306 trips. Known small case (4 points on a line, reversed): both versions returned the
points in line order.

| | Input plan | Old | New |
|---|---|---|---|
| Total straight-line length, all trips | 15,300.7 km | 7,981.2 km | 7,599.2 km (-4.8% vs old) |
| Trips where new is shorter / same / longer | | | 131 / 127 / 48 |
| Random input: longer than the input plan | | 0 of 153 | 0 of 153 |
| Arranged input: longer than the input plan | | **59 of 153** | **0 of 153** |
| Runtime per trip, median / p95 | | 4.1 / 5.9 ms | 3.8 / 5.4 ms |

By factor (exploratory, median change and new shorter / longer counts):

| Factor | n | Median change | New shorter | New longer |
|---|---|---|---|---|
| 1 day | 108 | 0.0% | 8 | 5 |
| 2 days | 108 | 0.0% | 39 | 37 |
| 3 days | 90 | **-15.1%** | 84 | 6 |
| random input | 153 | 0.0% | 56 | 36 |
| arranged input | 153 | 0.0% | 75 | 12 |
| car / subway / walk | 102 each | 0.0% | 49 / 41 / 41 | 20 / 14 / 14 |

Mean change: -3.5% overall, -14.5% for 3-day trips, +2.6% for 2-day trips.

### Interpretation

- Why the median is 0: 127 trips are ties, mostly 1-day trips (both versions find the same order) and
  arranged inputs that both versions leave alone. The pre-registered median test cannot detect a gain that
  appears in only part of the trips; that is why A1 fails while the total and the Wilcoxon test favour the
  new code.
- Where the new code is longer: in the five worst trips (all 2-day, random input) the old code put most
  stops on one day (12 + 4, 8 + 1) and the new code split them evenly (7 + 9, 3 + 6). Even days cost
  straight-line distance. This matches A3 (new balance better in 47% of multi-day trips, never worse).
  Whether even days are better for a traveller is a product choice, not something this metric shows.
- Arranged input: the old code made a sensible input plan longer in 59 of 153 trips; the new code never did,
  consistent with its rule of keeping the existing plan when its own result is longer (it kept the input in
  66 trips, all of them arranged inputs).

### Other explanations and limits

- Straight-line distance only. Both versions optimise time-based costs (mode speeds, parking, walking
  clusters), which changed between versions; with no keys the new code also compares candidates by a
  distance-like estimate, so this metric is close to its own criterion. No claim about real travel time.
- One city's 45 places, generated trips, 3 trips per cell; per-factor results are exploratory.
- The comparison is end to end; it does not show which part of the rework causes each difference.

## Part B: subtitle place extraction (rule-based path, fixed json3 input)

10 videos, all valid (caption text 3,901 to 15,110 characters, all inside the 20,000-character window).
A/A control: both versions gave identical output on a second run. Reference lists: two independent Sonnet
annotators, agreement (Dice) 0.67 to 1.00 per video; merged list 236 items, with 10 manual corrections
listed in `gold.fixlog.txt`.

| Scoring | Old P / R / F1 | New P / R / F1 | Mean F1 gain (95% CI) | Videos with higher recall |
|---|---|---|---|---|
| Exact (primary) | 0.11 / 0.13 / 0.11 | 0.34 / 0.32 / 0.30 | +0.183 (+0.111, +0.266) | 10 of 10 |
| Lenient containment (sensitivity) | 0.37 / 0.35 / 0.32 | 0.46 / 0.43 / 0.40 | +0.080 (+0.017, +0.147) | 7 of 10 |
| Transcript only, exact (ablation) | F1 0.04 | F1 0.19 | +0.151 (+0.076, +0.233) | |

Development exposure: 18 of the 236 reference items appear literally in the new code or its tests. Recall
on those: old 2/18, new 5/18. On the other 218: old 19/218, new 58/218, so the gain is not driven by names
the new code already contains.

### Interpretation

- The old extractor's candidates often carry leftover words from the previous sentence, for example
  "얹어 개운하게 먹어봅니다 광흥창역" or "하정 언니를 만나러 부산", so they rarely equal a real place name
  (exact precision 0.11). The lenient rule rescues many of these, which is why the gap narrows from 0.18 to
  0.08 under it. The new extractor splits sentences and strips particles before matching.
- The gain holds without title and chapters (transcript-only ablation), so it is not only the changed
  chapter handling.
- Absolute quality is still low (new exact F1 0.30): both versions cap the list at 20 candidates, and the new
  one spends some of them on chapter titles that are not places ("<Untitled Chapter 1>", "안녕 밀물이들").
  In the app, Gemini (when a key is set) and map verification filter this list further; neither is measured
  here.

### Other explanations and limits

- Reference lists come from two model annotators and my merge, not human annotators.
- 10 videos; 9 got a Korean caption track and one an Arabic track because the app picks a Korean track
  first and otherwise the first listed manual track. That is the app's behaviour, kept on purpose.
- Fixed json3 input; the new WebVTT parser, Gemini and map verification are not measured.

## Deviations from the design

- The known small case was run after the main optimizer runs instead of first. It passed, so no result
  changed.
- During video selection, YouTube rate-limited caption downloads (HTTP 429) for several candidates; those were
  skipped and the next result taken, as the validity rule allows. All skips are in `selection.json`.
- English-query videos mostly received creator-uploaded Korean caption tracks under the app's track rule
  (one Arabic). The design expected captions in the query language; the language and city factors are
  therefore not separated in Part B.
