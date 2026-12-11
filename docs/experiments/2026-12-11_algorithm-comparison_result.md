# Result: old vs new route optimizer and subtitle place extraction

Status: revised after the result review (verdict table `docs/reviews/2026-12-11_algorithm-comparison_result-review.md`).
Design: `2026-12-11_algorithm-comparison_design.md` (frozen at `d3be10c`). Harness, summaries and reference
lists: `2026-12-11_algorithm-comparison/`. Old code `3888e7d`, new code `d3be10c` (optimizer and extractor
unchanged since `fb0f12b`). Run 2026-12-11.

## Summary

| | Pre-registered test | Result | Verdict |
|---|---|---|---|
| A1 | median r <= -3% **and** one-sided 95% upper bound < 0 **and** Wilcoxon p < 0.05 | median 0.0%, upper bound 0.0%, Wilcoxon on r p = 2e-10 (only the third holds) | **fail** |
| A2 | r <= +1% in >= 90% of planned trips **and** p95 <= +5% | 85.0%, p95 +14.1% (max +66.3%) | **fail** |
| A3 | multi-day: median balance change <= 0 **and** worse share <= 25% | median 0, worse 0%, better 47% | pass |
| B1 | mean F1 gain >= 0.05 **and** 95% CI lower bound > 0 | +0.183 (CI +0.114 to +0.268) | **pass** |
| B2 | recall higher on >= 7 of 10 videos (technical target) | 10 of 10 | met |

Within these samples: the new extractor matched clearly more of the reference places; the new optimizer did
not shorten the typical trip by straight-line distance, was shorter on most 3-day trips, did not lengthen any
of the 153 already-arranged inputs, and gave more even days, while some 2-day trips got longer.

## Part A: route optimizer

306 planned trips from 51 sampled stop sets (each set reused for 3 transport types x 2 input types); 306
valid for both versions. Every run restored the snapshot and checked the restored row counts before
starting. A/A control: the second new run gave the same day assignment and order in all 306 trips.
Random-input check: neither version was longer than the random input in any of the 153 random-input trips.
Known small case (4 points on a line stored as L3, L1, L4, L2): both versions returned true and a line order
(L4 > L3 > L2 > L1).

| | Input plan | Old | New |
|---|---|---|---|
| Total straight-line length, all trips | 15,300.7 km | 7,981.2 km | 7,599.2 km (-4.8% vs old) |
| Trips where new is shorter / same / longer | | | 131 / 127 / 48 |
| Arranged input: longer than the input plan | | **59 of 153** | **0 of 153** |
| Runtime per trip, median / p95 | | 4.1 / 5.9 ms | 3.8 / 5.4 ms |

Sampling-unit sensitivity (51 stop sets as units): median of set medians 0.0% (95% CI -3.2% to 0.0%),
mean of set means -3.5%, Wilcoxon on set-mean r p = 0.004. Same picture as the per-trip analysis: no change in
the typical case, a gain concentrated in part of the sets.

By number of days, on the same stop counts (6 to 20 stops; 3-day trips have no 4-stop sets), exploratory:

| Days | n | Median change | Mean change | New shorter | New longer |
|---|---|---|---|---|---|
| 1 | 90 | 0.0% | +0.0% | 6 | 5 |
| 2 | 90 | 0.0% | +3.0% | 33 | 34 |
| 3 | 90 | **-15.1%** | **-14.5%** | 84 | 6 |

Other factors (all trips, median change; new shorter / longer): random input 0.0% (56 / 36), arranged input
0.0% (75 / 12); car 0.0% (49 / 20), subway 0.0% (41 / 14), walk 0.0% (41 / 14).

### Interpretation

- Why the median is 0: 127 of 306 trips are exact ties (mostly 1-day trips and arranged inputs). A test on
  the median cannot register a gain that appears in only part of the trips; A1 fails on its first two
  conditions even though the total, the mean and the Wilcoxon tests favour the new code.
- Longer 2-day trips: in 28 of the 37 two-day trips where the new route is longer, the new day split is more
  even (in the other 9 the split is the same). The six worst cases come from two stop sets: old splits
  12 + 4 and 8 + 1, new splits 7 + 9 and 3 + 6. Balance improvement and longer distance occur together here;
  this experiment does not isolate the day split as the cause, because ordering and cost models also changed.
- Arranged input: in this sample the new code never lengthened an arranged plan, while the old code lengthened
  59 of 153. The new code kept the input unchanged in 66 trips, all arranged inputs, consistent with its rule
  of keeping the existing plan when its own result is longer.

### Other explanations and limits

- Straight-line distance only. Both versions optimise time-based costs that changed between versions; with
  no keys the new code compares candidates with a distance-like estimate, close to this metric. No claim about
  real travel time.
- One city's 45 places, generated trips; per-factor results are exploratory. 51 independent stop sets, not
  306 independent trips.
- End-to-end comparison: which part of the rework causes each difference is not identified.

## Part B: subtitle place extraction (rule-based path, fixed json3 input)

10 selected videos, all valid (caption text 3,901 to 15,110 characters, inside the 20,000-character window;
at least 3 reference places each). A/A control: both versions gave identical output on a second run.

Reference lists: two independent Sonnet annotators; agreement (Dice) 0.67 to 1.00 per video. Merge links
names first, then name-to-variant; single-listed items were kept when their name and quote occur in the
annotated text (chapters line plus the title/transcript window); none were dropped. Manual corrections are in
`gold.fixlog.txt` with input/output hashes. Order: the merged list and the corrections were frozen before
the first extraction run, except one correction made after the first scoring (removing the variant
"Hanok village photo booth" from 북촌 한옥마을, a different place) and the merge fixes from the review. Scores
on the uncorrected merged list (`summaryB.prefix.json`): old F1 0.112, new 0.292, gain +0.179 (CI +0.112 to
+0.262), recall higher on 10 of 10, so the corrections do not change the result.

| Scoring | Old P / R / F1 | New P / R / F1 | Mean F1 gain (95% CI) | Higher recall |
|---|---|---|---|---|
| Exact (primary) | 0.11 / 0.12 / 0.11 | 0.34 / 0.31 / 0.29 | +0.183 (+0.114, +0.268) | 10 of 10 |
| Lenient containment (sensitivity) | 0.37 / 0.35 / 0.32 | 0.46 / 0.43 / 0.40 | +0.080 (+0.017, +0.146) | 7 of 10 |
| Transcript only, exact (ablation) | 0.05 / 0.03 / 0.04 | 0.24 / 0.17 / 0.19 | +0.151 (+0.078, +0.237) | 8 of 10 |

Development exposure: 18 of the 236 reference items appear literally in the new code or its tests (list in
`summaryB.json`). Recall on those: old 2/18, new 5/18; on the other 218: old 18/218, new 57/218. So a gain is
also seen without those 18 items; literal string checks cannot rule out other forms of exposure (rules
tuned on similar videos).

### Interpretation

- The old extractor's candidates often carry leftover words from the previous sentence, for example
  "얹어 개운하게 먹어봅니다 광흥창역" or "하정 언니를 만나러 부산", so they rarely equal a place name (exact
  precision 0.11). The lenient rule rescues many of these, which is why the gap narrows from 0.18 to 0.08.
- The gain is also seen with transcript only (no title, no chapters), so it is not only the changed chapter
  handling.
- Absolute quality stays low (new exact F1 0.29): both versions cap the list at 20 candidates, and the new one
  spends some on chapter titles that are not places ("<Untitled Chapter 1>", "안녕 밀물이들"). In the app,
  Gemini (when a key is set) and map verification filter this list further; neither is measured here.
- Scope: these are results on these 10 videos against model-made reference lists; the intervals describe
  variation across these videos, not all travel videos.

### Other explanations and limits

- Reference lists come from two model annotators and my merge, not human annotators.
- Caption tracks: eligibility used the query language, and the app's track rule then picked the input
  (Korean first, otherwise the first listed manual track): 9 videos got a Korean track (2 automatic, 7
  manual, including creator-uploaded Korean translations on English videos) and one an Arabic track. All
  15 caption download failures (HTTP 429) were on Korean tracks; whether this biased the sample is unknown.
  Language and city are therefore not separated.
- Fixed json3 input; the new WebVTT parser, Gemini and map verification are not measured.

## Deviations from the design

- The known small case was run after the main optimizer runs instead of first; it passed. Its input order is
  L3, L1, L4, L2, not a plain reversal as the design described.
- Video selection skipped candidates whose caption download failed (HTTP 429) and took the next result, as the
  validity rule allows; the other validity checks (length, reference count) were applied after selection
  rather than inside it and passed for all 10, so no replacement was needed. All skips are in
  `selection.json`.
- The first optimizer runs did not check that the snapshot restore succeeded. All three runs were repeated with
  a checked restore (row counts verified); the results above come from the checked runs and give the same
  summary figures as the first runs.
- The Wilcoxon test for A1 now uses the relative change r (the first draft ranked absolute differences).
