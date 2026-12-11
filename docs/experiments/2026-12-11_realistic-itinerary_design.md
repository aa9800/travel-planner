# Design: current vs realistic itinerary optimiser, scored on a traveller's scorecard (2026-12-11)

Status: draft for the Codex design review. Frozen when the first evaluation run starts.
Replaces `2026-12-11_route-optimality-gap_design.md` (superseded: a straight-line gap does not measure
what the app optimises or what a traveller feels; see its review verdict).
Interfaces: `docs/design/2026-12-11_realistic-itinerary_contract.md`.

## Question

Does the new pipeline (place profiles + road-network travel times + `scheduleTrip`) give day plans that a
traveller can follow better than the current optimiser (`d3be10c` pipeline), without making travel worse?

## Systems compared

- CUR: current `optimizeTripRoute` at the integration base commit (unchanged optimiser code).
- NEW: `optimizeTripRoute` after integration (profiles + `getTravelMatrix` + `scheduleTrip`).
- ABL (ablation, reported, not part of the verdict): NEW with `getTravelMatrix` forced to the estimate
  fallback, to separate the effect of the scheduler from that of the travel-time data.

Each system runs from its own throwaway worktree against a separate DB `travel_bench2` restored from one
snapshot before every system run (restore checked by row counts, as in the previous experiment).

## Trips (generated once, before any run; seeds fixed here)

- Place pool: all places in the enriched DB at freeze time, Seoul only, with coordinates. Pool hash and
  counts by category, hours coverage and meal-fit coverage are recorded at freeze.
- Generator seed 7300; evaluation trips use stop-set seeds 7301-7360 (60 sets). Development of the
  scheduler used seeds 1-50 only; no evaluation seed is used before the frozen run.
- Each set: 1 or 2 neighbourhoods (a realistic trip), 6 to 16 stops, 1 to 3 days (at least 2 stops per
  day), 25-40% restaurants (at least as many lunch-fit and dinner-fit places as days when the pool allows,
  otherwise as many as exist; recorded), 10-20% cafes, rest attractions/views/shopping. Start point: a
  lodging or station-like point for half the sets, none for the other half. Start date weekday cycles
  Mon..Sun across sets so closures matter.
- Each set in 3 modes (walk, transit, car) = 180 trips. Input order: random round-robin by day.
- Day window 10:00-21:00, stay minutes from the place profile default (same for both systems).

## Scorecard (independent evaluator, not the scheduler's objective)

The evaluator re-simulates every output with the same physics for all systems: day start 10:00,
stay minutes as above, travel minutes from `getTravelMatrix` with OSRM (walk/car) or the transit
estimate, both read from a frozen cache table copied after generation so all systems see identical
times. Stored arrival times of the systems are ignored. Per trip:

| Metric | Definition |
|---|---|
| M1 closed visits | visits where [arrive, depart] is not inside an opening interval of a place with `hours_known` |
| M2 meal hit rate | hits / opportunities. Opportunity: each day x {lunch, dinner} where the trip contains at least one place fit for that meal not used by another meal hit. Hit: a fit place arrived at in 11:30-13:30 (lunch) or 17:30-19:30 (dinner) |
| M3 travel minutes | sum over the trip, anchored like the app (start point, then previous day's last stop) |
| M4 walk-over days | days whose walking km exceed 8 (walk mode) or 5 (transit, car; walked legs only) |
| M5 overtime | minutes past 21:00, summed |
| M6 dropped | stops missing from the output or listed as unscheduled |
| M7 food in a row | consecutive restaurant visits within a day |

## Controls (all must pass, otherwise "undecidable")

1. Evaluator unit cases with known answers (a closed visit, a lunch hit, an overtime day, a walk-over
   day) pass.
2. A/A: each system run twice gives identical orders.
3. Validity: every output keeps the same set of stop ids (dropped ones counted in M6), stop_order 1..n.
4. Frozen travel cache: no evaluator call misses the cache.

## Decision rule (fixed now)

NEW is "better for travellers" only if all hold over the 180 trips:
1. M1: total closed visits NEW <= 25% of CUR's, and NEW has 0 closed visits in >= 95% of trips.
   (If CUR has fewer than 20 closed visits in total, M1 is reported but not used.)
2. M2: mean meal hit rate NEW - CUR >= +0.20, with the 95% bootstrap CI over the 60 sets above 0.
3. M3: median per-trip ratio NEW/CUR travel minutes <= 1.05 and p90 <= 1.25.
4. M5: total overtime NEW <= CUR.
5. M6: dropped stops NEW <= 2% of all stops.
M4 and M7 are reported, not used in the verdict. p-values: paired Wilcoxon on M3 for information.
Bootstrap: 10000 resamples of sets, seed 7399, percentile interval (2.5% and 97.5% order statistics,
indices floor(0.025B) and ceil(0.975B)-1, as in the previous experiment).

## Other explanations to check in the report

- Data effect vs scheduler effect: ABL vs NEW.
- Coverage: M1 can only count places with known hours; report the share of visits with known hours.
- Pool composition: restaurant share and meal-fit coverage limit M2; report by mode and by days.
- Synthetic trips and one city: no claim beyond Seoul synthetic trips of 6-16 stops.
- Transit times are estimates in both systems' scoring, not real timetables.
