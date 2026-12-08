initial disposition: fix

증거·누락 입력: `.impeccable/review/desktop.png`·`mobile.png` 대신 `docs/screenshots/`(`home.png`, `community.png`, `community-mobile.png`, `planner.png`, `extractor.png`)를 증거로 사용했으며, QUALITY BAR 카드·hook/detector 출력·`home`/`planner`/`extractor` 모바일 캡처·`impeccable concept-seed` 검증은 제공되지 않아 미검토함.

## persistence

- **pass (code-led 조건부):** `apps/web/PRODUCT.md`와 `apps/web/.impeccable/surfaces/apps-web.md`가 존재하며, `apps-web.md`가 code-led build(승인 comp·`.impeccable/build/state.json` 없음)임을 명시한다.
- `FORM`에 `seed: none (unavailable)`(user-pinned, no roll)가 기록되어 있으며, `DESIGN.md`는 기존에 없었으나 이번 마감 단계에서 `apps/web/DESIGN.md`로 작성되었다.
- `apps-web.md`의 `FINISH`가 요구하는 외부 Unsplash 래스터 출처(provenance) 기록은 `apps/web/DESIGN.md`의 `## Raster Provenance (Unsplash)` 절에, 수정 후 재캡처 기준 판정은 아래 `## verdict` 절에 기록했다.

## fidelity

| 요소 | 판정 | 근거 및 관찰 |
|---|---|---|
| **TYPE** | match | `Pretendard Variable` 단일 서체(`apps/web/src/main.tsx:1`, `global.css:67`)가 모든 화면에 적용되었고 제목·본문 크기/웨이트 대비가 `OWN-WORLD`와 일치한다. 단, `planner.png` 정류장 시각에 `tabular-nums`가 빠져 있다. |
| **MATERIAL** | contradicted | `OWN-WORLD`는 종이·잉크·1px 헤어라인·도트 그리드를 규정하고 `THESIS`는 전면 스톡 사진을 명시적으로 거부하나, `home.png` 첫 화면이 전면 Unsplash 스톡 사진(`.home-hero`)으로 채워졌고 `planner.png`는 중첩 카드와 0-오프셋 glow 그림자를 유지한다. |
| **GROUND** | match | `community.png`, `community-mobile.png`, `planner.png`, `extractor.png`의 전역 지면이 `OWN-WORLD`가 지정한 회색기 따뜻한 종이(`#f3f0e8`, `--paper`)와 청흑색 잉크(`#1c2733`, `--shell`/`--ink`)로 일치한다. |
| 상단 잉크 셸 바 (`.topbar`) | match | 모든 화면에서 `#1c2733` 상단 바, 2정류장 워드마크, 4개 메뉴, 버밀리온 활성 하단선, `EN/한국어` 토글, 로그인/마이페이지 버튼이 유지되며 `community-mobile.png`에서 2행으로 정상 재배치된다. |
| 4단계 흐름 레일 (`FlowLine`) | acceptable adaptation | `home.png`, `community.png`, `community-mobile.png`, `extractor.png`에 4정류장 노선이 렌더링된다(`community-mobile.png`는 좁은 폭 적응으로 힌트 숨김, `global.css:5187`). `planner.png`는 스크롤된 캡처라 상단 레일이 뷰포트 위에 가려져 육안 확인 불가(`AppShell.tsx:127`에는 연결됨). |
| 홈 첫 뷰포트 (`home.png`) | contradicted | `FIRST VIEWPORT`(좌 5/12 헤드라인+`Start with a video`+`See a sample trip`, 우 7/12 라이브 `SampleDayBoard`, 스톡 사진 없음)와 정면 충돌한다. `HomePage.tsx:65-83`이 전면 캠핑카 스톡 사진을 올리고 `SampleDayBoard`를 화면 하단(`HomePage.tsx:121-129`)으로 밀어냈으며 보조 CTA도 `Plan without a video`로 바뀌었다. |
| 일차 노선 색상 및 `D1` 라벨 (`planner.png`, `community.png`) | contradicted | `OWN-WORLD`와 `PRODUCT.md`(WCAG 2.2 AA)는 6개 일차 색(`--d1` 버밀리온~`--d6` 틸)과 `"D1"` 라벨 병기를 요구한다. `planner.png`는 구 Tailwind 팔레트(`dayAccent.ts:19-68`: Day 1 파랑 `#2563eb`, Day 2 주황 `#f97316`)와 숫자 단독 버튼(`1`, `2`)을 쓰고, `community.png` 카드 우상단도 텍스트 라벨 없는 색상 점만 표시한다. |
| 도식 지도 (`planner.png`) | contradicted | 도트 그리드 위 노선·정류장 표현은 `OWN-WORLD`와 맞으나, `.planner-canvas`(`min-height: 760px`)가 상단 `.planner-vault` 아래에 놓여 5번 정류장과 하단 캡션이 뷰포트 밖으로 잘린다(`PRODUCT.md` 원칙 2 위반). |
| 장소 추출 워크벤치 (`extractor.png`) | acceptable adaptation | 도트 그리드 입력 바, 2열 시트/이력 구조, 번호 원형 리스트는 `OWN-WORLD`와 합치한다. 다만 미검증 경고 상태가 초록 성공 배너로, 비활성 버튼이 무스타일 저대비 회색으로 노출된다. |
| 커뮤니티 스톡 사진 (`community.png`) | contradicted | `Hokkaido Biei & Furano Drive` 카드에 `coast` 풀의 열대 해변·보트 스톡 사진이 매핑되어(`RouteMarketCard.tsx:33-56`) 실제 목적지 사실성과 어긋난다. |

## ceiling

- QUALITY BAR 카드가 제공되지 않아 `apps-web.md`의 `OWN-WORLD`·`FORM` 기준으로 점검함.
- 미사용 고유 장치: (1) 홈 첫 화면에서 `SampleDayBoard`의 실시간 일차 하이라이트와 노선 드로잉 모션(`draw-line`)을 첫 뷰포트의 중심으로 세우는 구성, (2) 플래너의 중첩 카드 대신 수첩형 헤어라인 구분선(`1px solid var(--rule)`)과 8px/16px 도트 그리드 작업면의 일관된 적용, (3) 모든 일차 컨트롤(플래너 일차 전환기·타임라인·커뮤니티 카드)에 `D1`~`D6` 노선 칩(`.day-chip`)을 통일 적용하는 노선도 문법.

## material_fixes

1. **[Fidelity / Contract THESIS·FIRST VIEWPORT] 홈 첫 화면의 전면 스톡 사진을 제거하고 5/12 + 7/12 라이브 샘플 보드로 복원** — 화면: `home` (`docs/screenshots/home.png`) · 파일:줄: `apps/web/src/pages/HomePage.tsx:15-16, 65-83, 121-129`, `apps/web/src/styles/global.css:6552-6620` · 문제: `apps-web.md`가 금지한 전면 스톡 사진(`.home-hero`)을 첫 뷰포트에 배치하고 `SampleDayBoard`를 화면 하단으로 밀어냈으며 보조 버튼도 `See a sample trip` 대신 `Plan without a video`로 변경됨 · 고칠 방법: `HomePage.tsx`에서 `heroPhoto`와 `.home-hero`를 제거하고 이미 구현된 `.home-desk`(`global.css:5213`) 5/12 + 7/12 그리드 우측에 `SampleDayBoard`를 첫 화면으로 올리며 보조 CTA를 샘플 여행(`/community` 또는 샘플 섹션)으로 연결한다.
2. **[Fidelity / OWN-WORLD·WCAG 2.2 AA] 플래너 일차 팔레트를 `--d1`~`--d6` 토큰으로 통일하고 `D1` 라벨 병기** — 화면: `planner` (`docs/screenshots/planner.png`) · 파일:줄: `apps/web/src/lib/dayAccent.ts:19-68`, `apps/web/src/pages/PlannerPage.tsx:435-460`, `apps/web/src/components/planner/SchematicRouteMap.tsx:155` · 문제: `dayAccent.ts`가 구 Tailwind 팔레트(Day 1 `#2563eb`, Day 2 `#f97316`)를 반환해 `global.css:27-32`(`--d1` `#e0531f`~`--d6` `#0e8c8c`) 및 다른 화면과 색이 불일치하며, 일차 버튼에 `D1` 라벨 없이 숫자만 표시됨 · 고칠 방법: `dayAccentPalette`를 `--d1`~`--d6` 기준 6색으로 교체하고 `PlannerPage.tsx:457` 버튼 텍스트를 `D{day.dayNumber}` 형식으로 바꾼다.
3. **[Floor Refuse — Ban] 플래너의 금지된 대문자 eyebrow/kicker 라벨 제거** — 화면: `planner` (`docs/screenshots/planner.png`) · 파일:줄: `apps/web/src/pages/PlannerPage.tsx:414, 573-574`, `apps/web/src/styles/global.css:1152-1160` · 문제: `craft-floor.md`가 예외 없이 금지한 제목 위 대문자 eyebrow(`CURRENTLY VIEWING`, `.planner-vault__caption`)가 `"Seoul 2-Day Field Route"` 위에 노출되고 좌측 상단에도 `Results view` 상태 칩이 중복 배치됨 · 고칠 방법: `PlannerPage.tsx:573`의 `.planner-vault__caption`과 `global.css:1152-1160` 규칙을 삭제해 제목이 단독으로 기능하게 하고, 좌측 상단 `Results view` 칩도 제거한다.
4. **[Floor Refuse] 커뮤니티 테마 필터 활성 항목의 한쪽 세로 막대 제거** — 화면: `community` (`docs/screenshots/community.png`) · 파일:줄: `apps/web/src/styles/global.css:7002, 7016-7021` · 문제: 우측 `Theme` 필터 활성 항목(`All 10`)이 `border-left: 3px solid var(--d1)` 한쪽 세로 막대를 사용해 `craft-floor.md` Refuse 목록(한 면 테두리/사이드 스트라이프)을 위반함 · 고칠 방법: `border-left` 선언을 제거하고 `--paper-sunk` 배경 톤, 전체 `1px solid var(--rule-strong)` 테두리, 또는 선행 도트/체크 표시로 활성 상태를 나타낸다.
5. **[Fidelity / WCAG·Truth] 커뮤니티 카드 일차 점에 텍스트 라벨 병기 및 목적지 불일치 스톡 사진 교정** — 화면: `community`, `community-mobile` (`docs/screenshots/community.png`, `docs/screenshots/community-mobile.png`) · 파일:줄: `apps/web/src/components/cards/RouteMarketCard.tsx:33-56, 74-85` · 문제: `.community-post-card__days`가 텍스트 없이 색상 점(`.day-dot`)만 표시해 색상 단독 구분 금지(`PRODUCT.md`)를 위반하고, `Hokkaido Biei & Furano Drive` 카드에 `coast` 풀의 열대 해변 사진이 매핑됨 · 고칠 방법: `RouteMarketCard.tsx:74-85`에 `D1`~`Dn` 텍스트 또는 일수 라벨을 시각적으로 결합하고, 시드 경로 목적지에 맞는 검증된 이미지로 `imageSets` 매핑을 교체한다.
6. **[Floor Verify: Type·Depth / Refuse: Nested Cards] 플래너 타임라인 시각 잘림 수정, 중첩 카드 평탄화 및 0-오프셋 glow 제거** — 화면: `planner` (`docs/screenshots/planner.png`) · 파일:줄: `apps/web/src/components/planner/TimelineStopCard.tsx:87-106`, `apps/web/src/styles/global.css:1534, 1550-1606, 4278-4282`, `apps/web/src/pages/PlannerPage.tsx:412-461, 451-453, 563-617` · 문제: 2번 정류장(`Gyeongbokgung Palace`) 시각 `09:43`이 카드 우측 경계에 잘리고 `tabular-nums`가 없으며, `.planner-sidebar`/`.planner-vault` 안에 카드가 2~3겹 중첩되고 `.timeline-stop__index`(`0 0 0 6px var(--timeline-glow)`)와 활성 일차 버튼에 0-오프셋/색상 후광이 적용됨 · 고칠 방법: `.timeline-stop__header > div`에 `min-width: 0`, `.timeline-stop__header-actions`에 `flex-shrink: 0`, 시각에 `<time>` 태그를 적용하고, 내부 중첩 카드 테두리·그림자를 `1px solid var(--rule)` 헤어라인으로 평탄화하며 glow `box-shadow`를 삭제한다.
7. **[Floor Verify: Contrast·States·Copy] 장소 추출기 미검증 결과 배너를 경고 톤으로 분기하고 비활성 버튼 대비·스타일 보강** — 화면: `extractor` (`docs/screenshots/extractor.png`) · 파일:줄: `apps/web/src/pages/AiLabPage.tsx:72, 126, 211-219`, `apps/web/src/styles/global.css:2001-2003, 3974-3978` · 문제: 8개 장소 모두 위치 미검증으로 저장 불가한 결과가 초록 성공 배너(`.form-feedback--success`)로 표시되고, `.lab-stop-item` 안의 `Location unverified` 비활성 버튼이 `.place-list__item button` 규칙을 받지 못해 브라우저 기본 회색·저대비로 렌더링됨 · 고칠 방법: 미검증 후보만 있을 때는 `--warn`/`--warn-soft`를 쓰는 `.form-feedback--warn`으로 분기하고, `.lab-stop-item .place-list__button:disabled`에 패딩·`var(--r-md)`·`var(--paper-sunk)` 배경·`var(--ink-soft)` 텍스트(WCAG AA ≥4.5:1)를 명시한다.
8. **[Contract: Map as Evidence] 플래너 도식 지도의 5번 정류장 하단 이탈 방지** — 화면: `planner` (`docs/screenshots/planner.png`) · 파일:줄: `apps/web/src/styles/global.css:1645-1652`, `apps/web/src/pages/PlannerPage.tsx:562-662`, `apps/web/src/components/planner/SchematicRouteMap.tsx:15, 61-73` · 문제: `.planner-vault` 아래에 `min-height: 760px`인 `.planner-canvas`가 배치되어 1440×1150 화면에서 5번 정류장과 하단 안내 캡션이 뷰포트 아래로 잘려 전체 동선을 한눈에 검증할 수 없음 · 고칠 방법: `.planner-vault`를 접힌 단일 바 형태로 축소하고 `.planner-canvas` 높이를 `clamp(480px, calc(100vh - 220px), 680px)` 범위로 조정해 모든 정류장과 캡션이 첫 화면 안에 들어오게 한다.

## keep

청흑색 잉크 상단 셸 바(`.topbar`), 따뜻한 종이 지면(`#f3f0e8`), 4단계 지하철 노선 흐름 레일(`FlowLine`), 도트 그리드 위 도식 지도(`SchematicRouteMap`), 그리고 `community-mobile.png`의 깔끔한 2행 모바일 헤더·반응형 카드 구조는 수정 과정에서 희석하지 말고 유지한다.

## 처리

1. **미반영 (계약·문서 동기화)** — 사용자 결정(user decision 2026-12-06, "이미지 살리면서 더 여행스럽게")에 따라 홈 첫 화면의 풀블리드 밴 사진 히어로(`.home-hero`) 코드는 그대로 유지하고, `apps/web/.impeccable/surfaces/apps-web.md`(`THESIS`, `FIRST VIEWPORT`)와 `apps/web/DESIGN.md`를 해당 결정에 맞게 갱신했다. · 바꾼 파일: `apps/web/.impeccable/surfaces/apps-web.md`, `apps/web/DESIGN.md`
2. **반영** — `dayAccentPalette`를 `global.css`의 `--d1`~`--d6`(`#e0531f`, `#2f5fd0`, `#2e8b57`, `#9c3fb5`, `#e8a317`, `#0e8c8c`) 기준으로 교체해 플래너·도식 지도·타임라인이 동일한 일차 팔레트를 쓰도록 통일하고, 플래너 일차 전환 버튼이 기존 `.day-chip`과 `DAY_LINE_VARS`를 재사용해 `D1`, `D2` 라벨을 표시하도록 수정했다. · 바꾼 파일: `apps/api/test/dayAccent.test.js`, `apps/web/src/lib/dayAccent.ts`, `apps/web/src/pages/PlannerPage.tsx`, `apps/web/src/styles/global.css`
3. **반영** — 플래너의 대문자 eyebrow(`.planner-vault__caption`, `CURRENTLY VIEWING`)와 좌측 상단 중복 상태 칩(`Results view`)을 제거했다. · 바꾼 파일: `apps/web/src/pages/PlannerPage.tsx`, `apps/web/src/styles/global.css`
4. **반영** — 커뮤니티 우측 테마 필터(`.community-filter-item`)의 `border-left` 한쪽 세로 막대를 제거하고 `--paper-sunk` 배경과 전체 1px 내부 테두리(`--rule-strong`)로 활성 상태를 표시했다. · 바꾼 파일: `apps/web/src/styles/global.css`
5. **반영** — 커뮤니티 카드 우상단 일차 표시(`.community-post-card__days`)를 기존 `.day-chip`으로 교체해 `D1`~`Dn` 텍스트 라벨을 병기하고, `Hokkaido Biei & Furano Drive` 경로가 열대 해변 `coast` 풀 대신 호수·산악 드라이브 이미지 풀을 쓰도록 `galleryFor`를 교정했으며 우측 갤러리 타일 `min-height: 0; overflow: hidden;`을 보강했다. · 바꾼 파일: `apps/api/test/webFinishLogic.test.js`, `apps/web/src/components/cards/RouteMarketCard.tsx`, `apps/web/src/styles/global.css`
6. **반영** — 타임라인 정류장 시각에 `<time>`과 `tabular-nums`, `.timeline-stop__header > div`에 `min-width: 0`, `.timeline-stop__header-actions`에 `flex-shrink: 0`을 적용해 시각 잘림을 해소했고, `.planner-sidebar`·`.planner-vault` 내부 중첩 카드를 1px 헤어라인(`--rule`)으로 평탄화하며 `.timeline-stop__index`와 활성 일차 버튼의 glow 그림자를 제거했다. · 바꾼 파일: `apps/web/src/components/planner/TimelineStopCard.tsx`, `apps/web/src/pages/PlannerPage.tsx`, `apps/web/src/styles/global.css`
7. **반영** — `aiLabPlaceStatus.ts`에 `getExtractionFeedbackTone`을 추가해 미검증 후보만 추출된 경우 `.form-feedback--warn`(`--warn`/`--warn-soft`)으로 분기하고, `.lab-stop-item .place-list__button:disabled`에 패딩·`var(--r-md)`·`var(--paper-sunk)` 배경·`var(--ink-soft)` 텍스트·`var(--rule-strong)` 테두리를 명시했다. · 바꾼 파일: `apps/api/test/webFinishLogic.test.js`, `apps/web/src/lib/aiLabPlaceStatus.ts`, `apps/web/src/pages/AiLabPage.tsx`, `apps/web/src/styles/global.css`
8. **반영** — `.planner-vault`를 단일 요약 바로 축소하고 `.planner-canvas` 높이를 `clamp(480px, calc(100vh - 220px), 680px)`로 조정해 1~6번 정류장과 하단 안내 캡션이 첫 화면 안에 모두 들어오도록 했다. · 바꾼 파일: `apps/web/src/pages/PlannerPage.tsx`, `apps/web/src/styles/global.css`

## verdict (수정 후 재캡처 기준)

- **최종 판정:** `ship` (수정 후 재캡처 기준: `material_fixes` 1번은 2026-12-06 사용자 결정에 맞춰 계약 문서를 동기화했고 2~8번은 코드 수정 및 재캡처 5종에 모두 반영했으며 `FINISH` 계약 문서 요건도 충족함. 단, `home`/`planner`/`extractor` 모바일 캡처와 QUALITY BAR 카드는 이번 캡처 세트 범위 밖으로 미검토)
- **근거 캡처:** `7447451`·`e5d7737`에서 재캡처한 `docs/screenshots/home.png`, `docs/screenshots/planner.png`, `docs/screenshots/community.png`, `docs/screenshots/community-mobile.png`, `docs/screenshots/extractor.png` (Japan 지역 기준)
- **항목별 확인:**
  - `material_fixes` 1번: 2026-12-06 사용자 결정("이미지 살리면서 더 여행스럽게")에 맞춰 `apps-web.md`·`DESIGN.md` 계약 문서를 실제 홈 히어로 구성과 동기화함.
  - `material_fixes` 2~8번: 플래너 `--d1`~`--d6` 팔레트·`D1` 칩, eyebrow/중복 칩 제거, 커뮤니티 필터 `border-left` 제거, 커뮤니티 카드 `D1` 칩·홋카이도 사진 매핑, 타임라인 `<time>`·중첩 카드 평탄화·glow 제거, 추출기 미검증 경고 배너(`result.extraction` 기준)·비활성 버튼 대비, 플래너 도식 지도 첫 화면 수용까지 모두 코드 수정 및 재캡처 반영 완료.
  - `FINISH` 계약 문서: `apps/web/.impeccable/surfaces/apps-web.md`(16px 도트 그리드), `apps/web/DESIGN.md`(실제 CSS 토큰·선택자 기준 수치 및 Unsplash photo ID 출처 표), 본 마감 검토 파일 `verdict` 절 동기화 완료.
