---
version: 1
slug: "apps-web"
primary_target: "apps/web"
related_targets: []
---

# TripFlow web app — surface brief

Scope: the whole web app (`apps/web`), mode **Operate** (travellers plan; evaluators skim the flow in three minutes). Code-led build: an app screen, and no image generation on this machine.

Audience and job: a traveller turns places seen in a YouTube video into a day-by-day, map-checked plan; an evaluator must read the four-step flow (video → places → itinerary → share) at a glance.

Constraints: keep every route, API call and behaviour; EN default with KO toggle; WCAG 2.2 AA; usable at 360 px; honest empty, loading and error states (no raw "Failed to fetch").

## Direction contract

THESIS: A trip is a set of transit lines, one per day, drawn in a traveller's field notebook. Opens on Home with a full-bleed travel van photo hero without floating glass cards (user decision 2026-12-06: "이미지 살리면서 더 여행스럽게"), then shifts immediately into the paper-and-ink notebook grammar across the flow rail, route shelves, and workspaces.

OWN-WORLD: Pinned by the user: paper ground, ink text, day colours, map at the centre. Rendered as a field notebook crossed with a metro map: grey-warm paper (#F3F0E8) with a faint 16 px dot grid in work areas, blue-black ink (#1C2733) for text and the shell bar, hairline rules instead of floating cards, and six saturated day lines (vermilion, cobalt, pine, plum, saffron, teal) that always travel with a "D1" label. Pretendard for UI, tabular figures for times and distances.

STORY: The visitor sees the four-station flow line, learns that a video becomes places and places become day lines, opens a demo route, and can start their own.

FIRST VIEWPORT: Ink shell bar on top with wordmark, nav, language toggle. Home (user decision 2026-12-06): full-bleed travel van photo hero (`.home-hero`) with bottom scrim, plain headline about video → day plan, lede, primary "Start with a video" paper button (`.button--paper`), and secondary "Plan without a video" link (`/setup`) — no floating glass cards. Below the hero: the 4-station `FlowLine` band, the destination slide shelf, and the live `SampleDayBoard` section (two coloured day lines and stops beside the day list).

FORM: Field-notebook metro map, user-pinned (no roll). seed: none (unavailable)
Signature move: the flow and each day are drawn as transit lines — stations as stops, the line colour as the day — in the step rail, timelines, and map routes.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
