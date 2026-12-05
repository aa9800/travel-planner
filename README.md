# Travel Master

**Plan a trip from a YouTube travel video.** Paste a video link and the AI lab pulls the places mentioned in it, matches them to real map entries, and drops them into a day-by-day planner with travel times between stops.

Graduation project (team), 2026. This repository holds the web app and API as of April 2026.

| | |
|---|---|
| **AI lab** | Reads a YouTube video's captions, extracts place names with Gemini plus rule-based Korean/English patterns, and verifies each candidate against Kakao Local or Google Places. |
| **Planner** | Day-by-day itinerary with visit times, stay length and drag-to-edit stops. Travel legs between stops come from the Google Routes API, with a straight-line fallback. |
| **Region-aware maps** | Kakao Maps for trips in Korea, Google Maps elsewhere. |
| **Community** | Share a finished route, browse others' routes and copy one into your own planner. |
| **Accounts** | Email login with an `httpOnly` session cookie; sessions in memory or Redis. |

## Stack

- **Web** (`apps/web`): React 18, TypeScript, Vite, React Router
- **API** (`apps/api`): Node.js, Express, MySQL (`mysql2`), Redis sessions
- **Shared types** (`packages/shared`): types used by both sides
- **External APIs**: Gemini, Google Maps / Places / Routes, Kakao Maps / Local, YouTube captions

## Structure

```text
apps/
  api/   Express API. src/modules/{auth, ai-lab, trips, places, planner, community, home, my}
         SQL schema and demo seed data in src/database/sql/
  web/   React app. Pages: home, setup, planner, ai-lab, community, login, signup, my
packages/
  shared/  shared TypeScript types
```

## Run locally

Requires Node.js 20+ and MySQL 8. Redis is optional (`SESSION_STORE=memory` works without it).

```bash
npm install
cp apps/api/.env.example apps/api/.env   # fill in MySQL and API keys
cp apps/web/.env.example apps/web/.env
```

Run the SQL files in `apps/api/src/database/sql/` in order (`001` to `007`) against your database, then:

```bash
npm run dev:api
npm run dev:web
```

`npm run build` type-checks and builds the web app.

---

## 한국어 요약

유튜브 여행 영상 링크를 넣으면, 영상 자막에서 장소를 뽑아 실제 지도의 장소와 맞춰 보고 날짜별 여행 일정으로 만들어 주는 서비스입니다. 졸업작품(팀 프로젝트)이며, 이 저장소에는 2026년 4월 시점의 웹과 API가 들어 있습니다.

- **AI 랩:** 자막을 읽어 Gemini와 한·영 규칙으로 장소 후보를 뽑고, 카카오 로컬 또는 Google Places로 실제 장소인지 확인합니다.
- **플래너:** 날짜별 방문 시간과 체류 시간을 정하고, 장소 사이 이동은 Google Routes API로 계산합니다.
- **지도:** 국내 여행은 카카오맵, 해외 여행은 Google 지도를 씁니다.
- **커뮤니티:** 완성한 경로를 공유하고, 다른 사람의 경로를 내 플래너로 가져올 수 있습니다.

실행 방법은 위 "Run locally"를 따르면 됩니다. API 키와 DB 정보는 `.env`에만 넣고 커밋하지 않습니다.
