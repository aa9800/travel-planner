# Result: current vs realistic itinerary optimiser (2026-12-11)

Status: draft for the Codex result review. Design: `2026-12-11_realistic-itinerary_design.md` (with the
round 2 amendment). Data: `2026-12-11_realistic-itinerary/round2/` (summary, freeze record, raw outputs);
round 1 history in `round1/` with `round1/NOTE.md`.

## Verdict

**Undecidable.** Control 5 (M1 coverage) fails: only 16 sets and 16 input visits have known opening
hours (minimum 30 sets and 100 visits); the place data has hours for 35 of 672 places (OSM). All other
controls pass (unit cases, validity 180/180 for every run, A/A identical, frozen cache with no miss and
no estimate on walk/car legs). Even with M1 set aside, NEW would not pass: M3 and M6 fail.

## Round 2 scorecard (replay basis, 180 random-input trips, seeds 7401-7460)

| Rule | Criterion | CUR | NEW | Result |
|---|---|---|---|---|
| M1 closed visits | coverage first | 3 | 0 | undecidable (coverage) |
| M2 meal hit rate | mean diff >= +0.20 and CI low > 0 | | +0.363 (95% CI +0.301 to +0.430) | pass |
| M3 travel minutes | median ratio <= 1.05 and p90 <= 1.25 | 14,047 min total | 13,963 min total; median 1.065, p90 1.371 | **fail** |
| M4 walk-over days | NEW <= CUR per mode | walk 14, transit 0, car 0 | 0, 0, 0 | pass |
| M5 overtime past 21:00 | total and > 30 min days NEW <= CUR | 1,256 min, 9 days | 0 min, 0 days | pass |
| M6 dropped stops | <= 2% of stops and <= 1 per trip | 0 | 52 of 1,752 (3.0%), up to 8 in one trip | **fail** |
| M7 restaurants in a row (report only) | | 225 | 17 | |

Sensitivity on the visits both systems kept (1,700): M3 median ratio 1.104, p90 1.371; M5 131 vs 0 min.
Stored-schedule basis (secondary): M3 median 2.17 vs replay 1.07; CUR's stored times omit the waits and
stays that replay adds, so the stored basis is not comparable for travel; reported, not interpreted.

Ablation (NEW vs NEW with the estimate matrix, travel model only): travel 15,301 -> 13,963 min (median
ratio 0.966), meal hit rate unchanged (-0.005, CI -0.031 to +0.019). The road-network matrix lowers
travel by about 9% in total at the same meal quality.

## Interpretation (within the claim allowed by the design)

- On these synthetic Seoul trips NEW places meals at meal times far more often, removes overtime past
  21:00 and walking over the daily cap, and rarely puts restaurants back to back.
- NEW reaches the time and walking limits partly by dropping stops: 51 of 360 runs (random and arranged
  inputs) drop at least one stop (walk 25, car 16, transit 10); the largest drops (5-9 stops) are 3-day
  walk trips of 14-15 stops. CUR keeps every stop and runs late instead (1,256 min past 21:00).
- Per trip, NEW's travel is slightly longer (median +6.5%, p90 +37%) although the total is about equal,
  because NEW visits fewer stops. On common visits the median is +10%.
- Round 1 -> round 2: the travel regression shrank from median +59% to +6.5% after re-tuning on
  development data; round 1 also hid NEW's drops (harness bug, see `round1/NOTE.md`).

## Limits

- Opening hours are known for too few places to test closures; M1 says nothing.
- Synthetic trips, Seoul only, 5-16 stops; transit times are estimates in both systems' scoring.
- The scorecard overlaps with NEW's objective; CUR never had place profiles; gains include the data.
- Two harness reading bugs were fixed after seeing outputs (`round2/deviations.log`); neither changed a
  threshold or scoring rule, and the first pass is kept in `raw.tar.gz` (`first-pass/`).

## Next steps suggested by the result

1. Do not drop stops silently: when a day cannot fit, prefer running a little late or (walk mode)
   suggesting transit, and leave removal to the user.
2. Get opening hours for more places (TourAPI) so M1 can be tested.
3. Re-evaluate with fresh seeds after those changes.
