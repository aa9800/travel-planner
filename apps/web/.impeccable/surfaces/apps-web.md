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

THESIS: A trip is a set of transit lines, one per day, drawn in a traveller's field notebook. Refuses the category default of a full-bleed stock photo with glass cards floating over it.

OWN-WORLD: Pinned by the user: paper ground, ink text, day colours, map at the centre. Rendered as a field notebook crossed with a metro map: grey-warm paper (#F3F0E8) with a faint 8 px dot grid in work areas, blue-black ink (#1C2733) for text and the shell bar, hairline rules instead of floating cards, and six saturated day lines (vermilion, cobalt, pine, plum, saffron, teal) that always travel with a "D1" label. Pretendard for UI, tabular figures for times and distances.

STORY: The visitor sees the four-station flow line, learns that a video becomes places and places become day lines, opens a demo route, and can start their own.

FIRST VIEWPORT: Ink shell bar on top with wordmark, nav, language toggle. Home: left 5/12, a plain headline about video → day plan, the primary "Start with a video" button and a secondary "See a sample trip"; right 7/12, a live sample day board — a map panel with two coloured day lines and stops, the day list beside it — no stock photo.

FORM: Field-notebook metro map, user-pinned (no roll). seed: none (unavailable)
Signature move: the flow and each day are drawn as transit lines — stations as stops, the line colour as the day — in the step rail, timelines, and map routes.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
