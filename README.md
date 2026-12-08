# TripFlow

**Turn the places in a YouTube travel video into a day-by-day, map-checked trip plan.**

![React 18](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=fff)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=fff)
![Node.js / Express](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=fff)
![MySQL 8](https://img.shields.io/badge/MySQL-8-4479A1?style=flat-square&logo=mysql&logoColor=fff)
![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=fff)
![Google Maps](https://img.shields.io/badge/Google_Maps-API-4285F4?style=flat-square&logo=googlemaps&logoColor=fff)
![Kakao Maps](https://img.shields.io/badge/Kakao_Maps-API-FFCD00?style=flat-square&logo=kakao&logoColor=000)

![TripFlow home screen](docs/screenshots/home.png)

TripFlow reads a travel video's subtitles, pulls out the places it mentions, and lets you drop them onto the days of your trip. Each day becomes its own route line on the map, with travel time and distance between stops, so you can see whether a day actually works before you go. Finished routes can be shared, and other travellers can import ("fork") them into their own trip.

> Team graduation project. [한국어 요약은 아래에 있습니다.](#한국어-요약)

## Screenshots

Captured from the local dev environment in English. Home, planner and community shots use no external map keys (maps fall back to the schematic route view). The two place-extractor shots were taken with free-tier map keys and the region set per video: South Korea resolves places through Kakao first, Japan through Google. No Gemini key was used.

| Home (1440 px) | Planner with schematic route map (1440 px) |
| --- | --- |
| ![TripFlow home screen](docs/screenshots/home.png) | ![TripFlow planner screen with schematic route map](docs/screenshots/planner.png) |

| Place extractor — Japan (1440 px) | Place extractor — Korea (1440 px) |
| --- | --- |
| ![TripFlow place extractor screen for Japan](docs/screenshots/extractor.png) | ![TripFlow place extractor screen for South Korea](docs/screenshots/extractor-korea.png) |

| Community (1440 px) | Community mobile (390 px) |
| --- | --- |
| ![TripFlow community route feed](docs/screenshots/community.png) | ![TripFlow community screen at 390 px width](docs/screenshots/community-mobile.png) |

## The flow

1. **Extract.** Paste a YouTube link. The API fetches subtitles (`yt-dlp`), extracts mentioned places with Gemini (or a rule-based fallback), and matches each candidate against Google Maps (overseas) or Kakao Maps (Korea). Review the list and save the places you want.
2. **Arrange by day.** Set the trip region, dates, daily hours, and transport mode, then assign saved places to each day.
3. **Check the route.** The optimizer orders stops per day and calculates legs with Haversine distance, walking clusters, and a car penalty, using Google Routes or Kakao Mobility for real travel times when keys are set. Each day renders as its own coloured line on the map.
4. **Share or fork.** Publish a finished route to the community. Others can like, bookmark, comment, or import it into their own trip as an editable copy.

What TripFlow does **not** do: it does not generate a whole itinerary from a video on its own. The video step stops at place candidates; you decide which ones go on which day.

## Features

| Area | What exists |
| --- | --- |
| **Place extraction** | YouTube URL → subtitles (`yt-dlp`) → Gemini or rule-based extraction → Google / Kakao map lookup → save to your places |
| **Planner** | Multi-day trips, visit times, stay durations, stop reordering, route optimisation, weather panel |
| **Route checking** | Per-day legs with distance and time; Google Routes / Kakao Mobility when keys are set, Haversine fallback otherwise |
| **Community** | Route feed, route detail with map, likes, bookmarks, comments, import a route into your own trip |
| **Accounts** | Email sign-up and login, Redis sessions with `httpOnly` cookies, profile, admin page |
| **Interface** | English and Korean, keyboard accessible, responsive down to 360 px width |

## Architecture

```mermaid
flowchart LR
  Web["Web (React 18 + Vite + TypeScript)"] -->|"REST, httpOnly cookie"| API["API (Node.js + Express)"]

  API --> MySQL["MySQL 8"]
  API --> Redis["Redis 7 (sessions, cap counts)"]

  API --> YtDlp["YouTube subtitles (yt-dlp)"]
  API --> Kakao["Kakao Local & Mobility"]

  API --> Cap["apiUsageCap (daily cap)"]
  Cap -.-> Redis
  Cap --> Google["Google Places / Geocoding / Routes"]
  Cap --> Gemini["Gemini (optional)"]
```

- `apps/web`: React 18, Vite 5, and TypeScript client.
- `apps/api`: Node.js and Express API split into modules (`ai-lab`, `trips`, `community`, `auth`, plus `places`, `planner`, `home`, `my`, `admin`).
- `packages/shared`: shared types used across web and API.
- `compose.yaml`: local MySQL 8 and Redis 7 services.

## Run it locally

Requirements: Node.js 20+, Docker Desktop, and (for place extraction) [yt-dlp](https://github.com/yt-dlp/yt-dlp#installation) on your `PATH` or at `YT_DLP_PATH`.

```bash
npm install
docker compose up -d --wait      # MySQL (schema + demo data on first start) and Redis
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
npm run dev:api                  # http://localhost:4000
npm run dev:web                  # http://localhost:5173
```

If port 3306 is already taken by a local MySQL, start with `MYSQL_PORT=3307 docker compose up -d --wait` and set `MYSQL_PORT=3307` in `apps/api/.env`.

The demo database lives only in the `mysql-data` Docker volume. Reset it with `docker compose down -v && docker compose up -d --wait`.

Create an admin account (the seed contains no loginable accounts):

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='at-least-12-characters' node tools/create-admin.mjs
```

API keys are optional. Without a Gemini key, place extraction falls back to a rule-based matcher on the subtitles (fewer and rougher candidates); without map keys, travel legs fall back to a Haversine estimate and the web app falls back to the schematic route map. See `apps/api/.env.example` and `apps/web/.env.example`.

To stay within Google's monthly free tiers, the API enforces daily call caps that reset at US Pacific midnight (`America/Los_Angeles`). Defaults are Places `150`, Geocoding `300`, Routes `150`, and Gemini `200`. You can lower them with `API_DAILY_CAP_PLACES`, `API_DAILY_CAP_GEOCODING`, `API_DAILY_CAP_ROUTES`, and `API_DAILY_CAP_GEMINI`; setting a value above `floor(monthly free limit / 31)` is clamped down. Once a cap is reached, that service's external request is skipped: Routes and Gemini use the same fallback as a missing key, while a reached Places cap still tries Geocoding (which has its own cap) before leaving the candidate unverified. To stop all Google place lookups, lower both the Places and Geocoding caps. Counts are stored in Redis when `REDIS_URL` is configured, and fall back to process memory otherwise (memory counts reset to `0` when the server restarts). If Redis fails mid-day, counting restarts from `0` in memory, so that day can exceed its cap; the caps are a safeguard, not a billing guarantee.

## Team and my role

TripFlow started as a university graduation project built together by a small team, without a strict split of who wrote which part. I led the team and drove the overall planning and the content and UX design of the service.

In 2026 I took the project over on my own and reworked it for release: a security pass with a new test suite, a one-command Docker setup, an English/Korean interface, and a full redesign. I did this rework with AI coding assistants (Claude Code), directing the changes and reviewing each one.

## 한국어 요약

TripFlow는 유튜브 여행 영상의 자막에서 장소를 뽑아, 날짜별 일정과 지도 위 동선으로 정리해 주는 여행 플래너입니다. 팀원들과 함께 만든 졸업작품이며, 저는 팀장으로서 전체 기획과 서비스의 내용·화면 설계를 이끌었습니다. 2026년에는 혼자 프로젝트를 이어받아 보안 수정과 시험, Docker 실행 환경, 한·영 화면, 전체 리디자인을 했습니다. 이 작업은 AI 코딩 도구(Claude Code)를 써서 제가 방향을 정하고 변경마다 검토하며 진행했습니다.

1. **추출:** 유튜브 링크를 넣으면 `yt-dlp`로 자막을 받아 Gemini(미설정 시 규칙 기반 폴백)로 장소를 찾고, Google 지도(해외)나 카카오맵(국내)과 맞춰 후보를 보여 줍니다.
2. **일자 배치:** 여행 지역·일정·이동 수단을 정하고 저장한 장소를 날짜별로 배치합니다.
3. **경로 확인:** 날짜마다 다른 색의 노선으로 지도에 그리고, 이동 시간과 거리를 계산합니다(키가 있으면 Google Routes / Kakao Mobility, 없으면 Haversine).
4. **공유와 가져오기:** 완성한 경로를 커뮤니티에 올리고, 다른 사람의 경로를 내 일정으로 가져와 고칠 수 있습니다.

- 영상만으로 일정 전체를 자동으로 만들지는 않습니다. 영상 단계는 장소 후보까지이고, 어느 날에 넣을지는 사용자가 정합니다.
- 외부 API 호출은 `apiUsageCap` 모듈에서 일일 상한(Places 150, Geocoding 300, Routes 150, Gemini 200)으로 제한하며, 자세한 실행 방법은 위 [Run it locally](#run-it-locally)를 따르면 됩니다.
