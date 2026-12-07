# 판정표: tripflow-finish (a69d3aa..e5d7737)

- 대상: 화면 문제 4건(세션 경로·날씨·015·약도), 지역 라우팅, impeccable 마감 2~8 반영, DESIGN.md·계약 갱신, 스크린샷. 작성 agy, 판정 Claude.
- 검수: dual-review.sh 1회. agy 결과 있음. Codex는 첫 실행에서 지시문 문구("명령 실행 금지") 때문에 저장소를 읽지 못했고, 문구를 고쳐 다시 실행했으나 사용량 한도(14:08까지)로 결과 없음 → Codex 몫은 Claude가 직접 검토(세션 경로·날씨 날짜 경계·지역 라우팅, 추가 결함 없음). 결과를 낸 호출 1회, 남은 2회.

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| F1 | 015 미적용 DB에서 014 영어 제목까지 기본 SQL로 떨어지고 60초 캐시 (agy) | [맞음] | localizedQuery.js:26-56, fallbackSql이 모든 *_en 제거 | 단계적 폴백 + 시험 |
| F2 | AiLabPage가 세션 확인 없이 보호된 overview 요청(401) (agy) | [맞음] | AiLabPage.tsx:35-49, aiLab.routes.js:8 requireAuth | 세션 확인 후 요청 + 시험 |
| F3 | /api/auth/session에 Cache-Control: no-store 없음 (agy) | [맞음] | apps/api/src 전체에 no-store 없음 | no-store·Vary: Cookie |
| F4 | korea에서 Kakao가 예외를 던지면 Google(KR) 폴백 안 됨 (agy) | [맞음] | aiLab.service.js:1510-1536 단일 try. 지역 목록을 ["korea"]로 좁힌 589bc2b 이후 퇴행 | Kakao 호출 분리 + 시험 |
| F5 | apps-web.md 도트 그리드 8px, 코드 16px (agy) | [맞음] | global.css:52 `16px 16px` | 문서 수정 |
| F6 | DESIGN.md 값·줄 번호가 코드와 다름(.button 0.92rem/700 등) (agy) | [맞음] | global.css:4950-4957 확인 | 실제 값으로 수정 |
| F7 | 인증 검증·사용자 응답 매핑이 3곳에 복제 (agy, 구조) | [맞음] | auth.middleware.js resolveOptionalAuth·requireAuth·requireAdmin, auth.routes.js /session·/me·/profile | 공통 함수로 합침 |
| F8 | 배너 톤을 방금 실행한 추출이 아닌 목록 첫 항목으로 계산 (agy) | [맞음] | AiLabPage.tsx:74-75 | result.extraction 우선 |
| F9 | 지원 캐시 키가 SQL 문자열 전체, 동적 IN 목록마다 별도 항목 (agy) | [맞음] | localizedQuery.js:28, content.repository.js:554-570 | F1과 함께 기능 키 단위로 |
| F10 | 시험 누락: 날씨 자정 경계, 차단 사용자·무효 쿠키 세션 (agy) | [판단] | 동작은 Claude가 코드로 확인(결함 없음) | 시험만 추가 |
| F11 | 댓글 작성자에 nickname_en 미반영 (agy, 추측) | [판단] | community.repository.js 댓글 조회 u.nickname만, 012 시드에 데모 사용자 참조 38곳 | 데모 행에 한해 반영 |
| F12 | 계약 FINISH의 verdict·Unsplash 출처 기록 미완료 (agy) | [맞음] | 마감 검토 파일 9행 | 출처·verdict 기록 |

## 수정 결과

| # | 커밋 | 시험 이름 / 검증 |
|---|---|---|
| F1 | `2679000` | `localization F1: 014-only DB (without 015) keeps 014 English titles/descriptions/destinations while falling back author/tags` |
| F2 | `647bfec` | `auth session web: AppShell, CommunityPage, PlannerPage, and AiLabPage check session before protected requests` |
| F3 | `5403417` | `auth session: GET /api/auth/session returns 200 with user: null when logged out`, `auth session: GET /api/auth/session returns 200 with active user when session cookie is valid`, `auth session F10: GET /api/auth/session returns unauthenticated for blocked user and invalid cookie` |
| F4 | `5403417` | `F4 travelRegion fallback: korea falls back to Google(KR) when Kakao throws, while overseas never calls Kakao` |
| F5 | `0bbf35f` | 문서 수정 (`apps/web/.impeccable/surfaces/apps-web.md`: 16 px dot grid) |
| F6 | `0bbf35f` | 문서 수정 (`apps/web/DESIGN.md`: `.button` 0.92rem/700, `body` line-height 1.5, `.day-chip` 0.78rem/800, `.lang-toggle__option` 6px/0.8rem/700, 선택자 참조 전환) |
| F7 | `00d9444` | 기존 인증·세션 시험 전체 통과 (`auth.middleware.js` `resolveAuthState`, `auth.routes.js` `toAuthUserResponse`) |
| F8 | `647bfec` | `aiLabPlaceStatus F8: computes banner tone from result.extraction first and falls back to overview[0]` |
| F9 | `2679000` | `localization F9: feature-key cache avoids re-probing tag_name_en across varying IN (...) lengths` |
| F10 | `5403417` | `weather forecast range F10: handles local midnight and year rollover boundaries accurately`, `auth session F10: GET /api/auth/session returns unauthenticated for blocked user and invalid cookie` |
| F11 | `2679000` | `localization F11: community detail comments localize demo author nickname_en on en and keep regular users intact` |
| F12 | `0bbf35f` | 문서 수정 (`apps/web/DESIGN.md` `## Raster Provenance (Unsplash)`, `docs/reviews/2026-12-07_impeccable-finish.md` `## verdict (수정 후 재캡처 기준)`) |

## 재검수(agy 단독, tripflow-finish-fix)

- 출처: `/home/yyy/agy-reviews/20261207-104023_tripflow-finish-fix.md`

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| R1 | `DESIGN.md`의 `components.nav-link`가 `typography.label`(`0.8125rem`)·`ink-on`으로 기재되어 `global.css:4807-4837`(`.nav__link`: `0.9rem`, `600`, 기본 `color-mix(in srgb, var(--ink-on) 72%, transparent)`, hover/active `var(--ink-on)`)와 불일치 (agy) | [맞음] | `apps/web/src/styles/global.css:4807-4837` 확인 | `apps/web/DESIGN.md`의 `components.nav-link`를 `fontSize: "0.9rem"`, `fontWeight: 600`, `textColor: "color-mix(in srgb, var(--ink-on) 72%, transparent)"`, `hoverTextColor`/`activeTextColor: "{colors.ink-on}"`로 수정 |
| R2 | `docs/reviews/2026-12-07_impeccable-finish.md` 첫 줄 `disposition: fix`와 하단 `verdict`의 `pass`가 상충하고 리뷰어 어휘(`recapture`/`rebuild`/`fix`/`ship`)와 어긋남 (agy) | [맞음] | `docs/reviews/2026-12-07_impeccable-finish.md:1,57-59` 확인 | 첫 줄을 `initial disposition: fix`로 바꾸고 하단 `verdict` 최종 판정을 `ship`으로 변경하며 수정·재캡처·문서 동기화 근거와 미검토 범위를 함께 기재 |
| R3 | `community.repository.js`의 `createCommunityRouteComment` 반환 조회가 `u.nickname AS author`만 조회하고 `lang`을 전달하지 않아 영어 화면 데모 계정 댓글 작성 응답과 재조회 응답의 작성자명이 불일치 (agy) | [맞음] | `community.repository.js:1135-1159`, `community.routes.js:134-138` 확인 | 공통 함수 `queryLocalizedComments`로 상세 조회와 댓글 생성 직후 반환 조회의 `executeLocalizedQuery` 경로·`lang` 매핑을 통합하고 `community.routes.js`에서 `resolveRequestLang(req)`를 전달. 시험 `localization F11: createCommunityRouteComment localizes demo author nickname_en on en and falls back without 015` 추가 |
