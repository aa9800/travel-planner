# 판정표: tripflow-agy-pass (fe27c86..b813e32)

- 대상: agy가 작성한 디자인(96bf56e, 8f51df9)과 기능(e33e5be) 묶음
- 검수 도구: Codex gpt-6.2-sol high, agy gemini-4-neon-medium (둘 다 결과 냄). 이 변경의 1·2회째. 3회째는 수정분 Codex 단독 재검수.
- 처리: 사용자 방침(구현은 agy)에 따라 agy가 지적마다 시험·재현 스크립트로 먼저 재현한 뒤 고쳤다. Claude 검증: 시험 98/98 직접 재실행, tsc 통과, 기존 시험에서 지운 단언 2개는 더 엄격한 단언으로 대체(<= → <, < 10 → 1~2.5 범위), 50개 입력 계산량·거리 비증가·숙소 유지 시험 존재 확인. 나머지 개별 재현은 agy 보고에 근거(Claude 미재현).

| 번호 | 출처 | 판정 | 근거 | 처리 | 추가한 시험 |
| --- | --- | --- | --- | --- | --- |
| M1 | Codex #1, Agy #1 | 맞음 | `applyMealAndRestSlots`/`moveBestStopToTimeSlot`이 거리 증가·`endAnchor` 미검사(재현 4.45km→5.55km), `optimizeTripRoute` 저장 전 총거리 미비교 | `endAnchor` 반영, 거리 증가 슬롯/재배치 차단, 저장 전 기존 경로와 총거리 비교해 증가 시 기존 경로 유지 ([trips.optimizer.js]) | [optimizer.test.js] (거리 비증가) |
| M2 | Codex #4, Agy #2 | 맞음 | 50개 입력 `startAnchor=null` 재현 시 비용 호출 `43,683,451회`(19.6초), 초기 순서 기준선 미비교 | 비용 행렬 1회 사전 계산, `O(1)` 델타 2-opt/Or-opt, `maxIterations=100`, 시작 후보 상한 8개, 초기 순서 기준선 비교 ([trips.optimizer.js]) | [optimizer.test.js] (50개 ≤10,000회·<500ms, 15개 비악화) |
| M3 | Codex #5 | 맞음 | 숙소 고정 전 `redistributeStopsByDay` 실행으로 일차 간 숙소 이동 가능, 숙소 2곳 이상이면 자동 고정 생략 | 재배정 전 일차별 `lodging` 확정·제외, `optimizeDayRoute`에서 다중 숙소도 마지막(및 첫 위치 시 첫) 숙소 고정 ([trips.optimizer.js]) | [optimizer.test.js] (2일차 숙소 보존·다중 숙소 고정) |
| M4 | Agy #4 | 맞음 | `toRouteAnchor`가 `hasValidCoordinates` 미사용, `optimizeRouteOrder`/`optimizeDayRoute`/`buildDayBuckets`에 `(0,0)` 필터 부재 | `toRouteAnchor`에 `hasValidCoordinates` 적용 및 3개 함수에서 `(0,0)`·무효 앵커 분리 제외 ([trips.optimizer.js]) | [optimizer.test.js] (`(0,0)`·무효 앵커 제외) |
| M5 | Agy #5 | 맞음 | `optimizeCarDay`가 `prevPoint`/`nextPoint` 경계 구간까지 `internalWalk: true` 전달 | `from !== prevPoint && to !== nextPoint`일 때만 `internalWalk: true` 적용 ([trips.optimizer.js]) | [optimizer.test.js] (`optimizeCarDay` 경계 비용) |
| M6 | Codex #16 | 맞음(부분 보류) | 20m 미만 `distanceKm: 0`, 미사용 `forceCar`/`skipParkingPenalty` 존재. 일차 균형 벌점(`2/1.5/1.0`)은 계약 미정이라 보류 | 20m 미만 서로 다른 좌표의 `distanceKm` 보존(기존 시험 호환 위해 `minutes: 0` 유지), 두 우회 옵션 제거 ([trips.optimizer.js]) | [optimizer.test.js] (`<20m` 실거리 > 0) |
| M7 | Codex #18a, Agy #16 | 맞음 | Or-opt `<=` 단언, 6-stop 검증 누락, `(0,0)` 시험 `< 10` 상한만 존재 | Or-opt `<` 및 기대 순서 단언, 6-stop 추가, `(0,0)` `> 1 && < 2.5` 범위 강화 ([optimizer.test.js]) | 기존 테스트 강화 |
| M8 | Codex #2 | 맞음 | SQL 014 미적용 DB에서 `*_en` 조회 시 `ER_BAD_FIELD_ERROR` 실패 | [localizedQuery.js] 신설 및 [content.repository.js], [community.repository.js] 폴백 적용 | [demoLocalization.test.js] (pre-014 DB 폴백) |
| M9 | Codex #12, Agy #13 | 맞음 | `eng`/`enm`/`kok`·`q=2`/`q=-1` 통과, `destination_en` 공백 시 `"제주 departure"` 혼합 문장 반환 | `en`/`en-`·`ko`/`ko-` 및 `0<=q<=1` 검증 ([requestLang.js]), `destination_en` 비어 있으면 한국어 설명 유지 ([content.repository.js]) | [demoLocalization.test.js] (태그/q값, 혼합 문장 방지) |
| M10 | Agy #14 | 맞음 | `publishCommunityRoute` 재발행 시 `title_en`, `description_en` 미초기화 | 재발행 UPDATE에 `title_en = NULL, description_en = NULL` 추가(폴백 포함) ([community.repository.js]) | [demoLocalization.test.js] (재발행 시 `*_en` NULL) |
| M11 | Codex #18b | 맞음 | `014` 시험이 `ELSE` 보존과 `WHERE id BETWEEN` 범위를 미검증 | `ELSE title_en/destination_en/description_en` 및 `WHERE id BETWEEN` 단언 추가 ([demoLocalization.test.js]) | 기존 `migration 014` 시험 강화 |
| M12 | Agy #19 | 보류 | `community.repository.js:441,473` `if (false)`는 자유 게시글 계약과 연계된 비활성 분기이며 동작을 깨지 않음 | 변경 안 함 | - |
| M13 | Codex #8, Agy #3 | 맞음 | `경복궁/덕수궁` 누락, `경복궁,덕수궁` 병합, 챕터 끝 1글자 조사 절단(`을지로`→`을지`, `제주도`→`제주`, `우도` 탈락 등) | 구두점 경계 분할 선행, 챕터 정제는 2글자 이상 조사만 제거 ([aiLab.service.js]) | [aiLabExtraction.test.js] (`경복궁/덕수궁`, `,`, `을지로`/`제주도`/`우도` 등) |
| M14 | Codex #9 | 맞음 | `parseVttTranscript`가 큐 본문 내 `NOTE`/`STYLE`/`REGION` 줄을 메타 블록으로 오인해 삭제 | `inCue` 상태 추적으로 큐 밖에서만 `NOTE`/`STYLE`/`REGION` 스킵 ([aiLab.service.js]) | [aiLabExtraction.test.js] (큐 본문 `NOTE`/`STYLE`/`REGION` 보존) |
| M15 | Codex #10 | 판단 필요 | 지도 검증 없이 자막 후보를 반환·저장할 경우 `(0,0)` 공개 `places` 행 생성 및 응답 스키마 변경 계약 판단 필요 | 변경 안 함 | - |
| M16 | Agy #7 | 맞음 | `inferTravelRegionsFromText`의 `"나라"` 부분 문자열이 `"우리나라"`를 `japan`으로 오탐 | `"나라현"`, `"나라공원"`, `"나라 사슴"`, `"나라시"` 등 구체 표현으로 교체 ([aiLab.service.js]) | [aiLabExtraction.test.js] (`"우리나라"` 비오탐·`"나라공원"` 매칭) |
| M17 | Agy #8 | 맞음 | `"작은 카페"`, `"동네 카페"`, `"있는 카페"`, `"갔던 시장"` 등 관형어/수식어 오탐 | 관형형 어미 패턴 및 수식어 목록 보강해 look-back·선두 제거 중단 ([aiLab.service.js]) | [aiLabExtraction.test.js] (관형어 오탐 차단) |
| M18 | Codex #17, Agy #17 | 맞음(부분 보류) | `비자림`/`연무장길`/`가로수길` 3종·빈 결과 미검증. `"Oka"` 제거는 기존 시험(`Shikisai no Oka`) 보호를 위해 보류 | 고유 지명 3종·혼동 명사·무장소 자막 빈 배열 시험 추가 | [aiLabExtraction.test.js] (고유 지명 3종·빈 결과) |
| M19 | Codex #11, Agy #6, #18 | 맞음 | `stopOrder` 생략 시 999 클램프, 일차 이동 시 이전 `stop_order` 복사 충돌, 재정렬 동점 시 순서 밀림 | 999 상한 제거, 일차 이동+생략 시 `MAX+1` 부여, `normalizeStopOrders` 우선 순번 삽입 ([trips.repository.js]) | [dateFormatting.test.js] (1001 보존, 일차 이동, 앞 순번 이동) |
| M20 | Codex #3 | 맞음 | `<Fragment key={lang}>`로 언어 전환 시 전체 재마운트·입력/초점 손실 | `key={lang}` 제거 ([LanguageProvider.tsx]), [HomePage.tsx]·[CommunityPage.tsx]·[CommunityRoutePage.tsx]·[MyPage.tsx] 서버 번역 데이터만 `lang` 변경 시 재조회 | `tsc --noEmit` 확인 |
| M21 | Codex #6, Agy #10a | 맞음 | 동기 실패 시 거부된 Promise 캐시 덮어쓰기, 빠른 반환에서 `Map` 검사 누락(모의 실행 재현) | `pending` 선등록 + `startLoading()` 분리 및 `isKakaoMapsReady()` 통일 ([kakaoMaps.ts]) | 스크래치 모의 검증(`repro-web.mjs`) 통과 |
| M22 | Codex #7, Agy #10b | 맞음 | `importLibrary`만 있으면 `Map` 없어도 성공 캐시, 빠른 반환에서 `Map` 검사 누락(모의 실행 재현) | `Map` 생성자 필수 검증 + `pending`/`isGoogleMapsReady()` 적용 ([googleMaps.ts]) | 스크래치 모의 검증(`repro-web.mjs`) 통과 |
| M23 | Agy #9 | 맞음 | Kakao `hoverOverlay` 미추적 누수, Google `infoWindow` cleanup 누락, 비동기 렌더 경쟁 상태 위험 | `activeHoverOverlayRef`·`renderSeqRef` 추가 및 `infoWindow` cleanup 등록 ([PlannerCanvas.tsx]) | `tsc --noEmit` 확인 |
| M24 | Agy #15 | 맞음 | `startPoint` 이동 시간 미누적 및 `(0,0)` 장소에서 `stayMinutes` 미누적(모의 실행 재현) | `currentMinutes`에 `startPoint` 이동 시간 및 `(0,0)`/마지막 분기 `stayMinutes` 반영 ([plannerPreview.ts]) | 스크래치 모의 검증(`repro-web.mjs`) 통과 |
| M25 | Codex #13 | 맞음 | 테마 필터 `radiogroup`에 방향키 이동 및 roving `tabIndex` 부재 | roving `tabIndex` 및 `Arrow`/`Home`/`End` 키보드 이동 구현 ([CommunityPage.tsx]) | `tsc --noEmit` 확인 |
| M26 | Codex #14 | 맞음 | 카드 제목·작성자·본문에 단어 내 줄바꿈 규칙 부재 | `overflow-wrap: anywhere` 추가 ([global.css]) | - |
| M27 | Codex #15, Agy #11 | 맞음 | 샘플 데이터 한·영 문자열 및 `"carousel"`/`"slide"` 하드코딩 | [ko.ts]·[en.ts] 키 이관 및 [SampleDayBoard.tsx]·[DestinationSlides.tsx] `useT()` 전환 | `tsc --noEmit` 확인 |
| M28 | Agy #12 | 맞음 | `<li tabIndex={0} onClick>`에 키보드 토글·`aria-pressed` 부재 | 일차 헤더를 `<button type="button" aria-pressed={...}>`로 전환 ([SampleDayBoard.tsx]) | `tsc --noEmit` 확인 |
| M29 | Agy #20 | 보류 | [PageHeader.tsx] 미사용 `eyebrow` prop은 동작을 깨지 않음 | 변경 안 함 | - |

- M15(지도 검증 없이 자막 후보 반환)는 제품 계약 판단이라 사용자 결정 대기.

## 3회째: 수정분 재검수 (Codex 단독, b813e32..07e9cd1)

검수 3회를 모두 썼다. 아래는 Codex가 모의 실행으로 재현했다고 보고한 지적이며, Claude는 개별 재현을 하지 않았다(판정 미검증). 동작 결함이 남았으므로 고칠지·수용할지·재설계할지 사용자 결정 대기.

| # | 지적 | 심각도 | 상태 |
|---|---|---|---|
| F1 | 직선거리 추정으로 후보를 승인하고 도로 거리를 저장해 기존 3km가 32km로 저장 (trips.optimizer.js:2841) | 높음 | 결정 대기 |
| F2 | 일차 재배치에서 출발 숙소가 첫 위치를 잃음 (trips.optimizer.js:2415) | 높음 | 결정 대기 |
| F3 | 순번 상한을 MAX_SAFE_INTEGER로 올려 INT 범위 초과 가능 (trips.repository.js:1257) | 중간 | 결정 대기 |
| F4 | 이름만 수정해도 일차 전체 순번 재부여 (trips.repository.js:1349) | 중간 | 결정 대기 |
| F5 | 가운뎃점(·)으로 이은 장소 병합, 챕터 조사 잔존 (aiLab.service.js:883) | 중간 | 결정 대기 |
| F6 | 게시 직후 이전 언어 목록 응답이 늦게 와서 덮어씀 (CommunityPage.tsx:225) | 중간 | 결정 대기 |
| F7 | 시간 초과된 Google 로딩이 늦게 끝나 전역 생성자 교체 (googleMaps.ts:322) | 중간 | 결정 대기 |
| F8 | Google LatLng·Places, Kakao services.Places 생성자 미확인 성공 (googleMaps.ts:331) | 중간 | 결정 대기 |
| F9 | Accept-Language `q=1.` 거부 (requestLang.js:15) | 낮음 | 결정 대기 |

## 3회째 결함 처리 (사용자 결정 2026-12-07: agy가 고치고 검수 1회 추가)

- agy가 F1~F9와 M15(사용자 결정: 위치 미확인 후보도 보여 줌)를 시험으로 재현한 뒤 수정, 판정 모두 [맞음](agy 보고). 커밋 62da472.
- Claude 검증: 시험 112/112 직접 재실행, tsc 통과, 시험 파일에서 지운 단언 0건, 기존 aiLab.test.js는 추가만(227줄).
- 4회째(사용자 승인 상한 초과): Codex 단독 재검수 tripflow-agy-fix4(ef89985..62da472) 배경 실행. 결과는 다음 세션에서 판정.

| F1 | 맞음 | 직선거리 추정치(`computePlansTotalDistanceKm`)로 후보를 승인하고 실제 저장은 제공자 도로 거리(`buildRouteSegments`)를 사용해 모의 Kakao 응답에서 기존 `3km` 경로가 `32km` 후보로 덮어써짐을 재현 | [trips.optimizer.js]에 `evaluatePlansWithSegments`, `computeSegmentsTotalDistanceKm`, `fetchCachedRouteSegment`를 도입해 기존·후보 모두 저장 기준 도로 거리로 비교·갱신하고 [optimizer.test.js]에서 `+ 0.02` 허용 제거 | `optimizer F1: compares candidate vs original using provider road distance and keeps shorter original (3km vs 32km)` |
| F2 | 맞음 | `planRedistributedStopsByDay`가 숙소를 무조건 일반 장소 뒤에 붙여 2일 일정 첫날 `StartHotel(1) → View → EndHotel`이 `View → StartHotel(2) → EndHotel`로 바뀜을 재현 | [trips.optimizer.js]에 `extractOriginalDayLodgingLayout`을 추가해 원래 일차별 출발/중간/도착 숙소 위치와 `fixedStartId`/`fixedEndId`를 기록·복원하고 `optimizeDayRoute`에 전달 | `optimizer F2: preserves original departure and arrival lodgings across 2-day redistribution` |
| F3 | 맞음 | `updateTripStop`이 `Number.MAX_SAFE_INTEGER`를 상한으로 써 `2147483648`이 `INT` 열 `stop_order` SQL 파라미터로 그대로 전달됨을 재현 | [trips.repository.js]에 `MAX_INT32 = 2147483647`을 두고 `createTripStop`·`updateTripStop`에서 대상 일차 실제 삽입 가능 범위(`min(MAX_INT32, otherCount + 1)`)로 제한 | `trips F3: clamps explicit stopOrder to INT range and target day insertable bounds` |
| F4 | 맞음 | `name`만 수정해도 `normalizeStopOrders`가 실행돼 `stop_order = 1001`인 단일 장소가 후속 SQL에서 `1`로 재번호화됨을 재현 | [trips.repository.js]에서 `dayChanged` 또는 `orderChanged`일 때만 `normalizeStopOrders` 및 `syncStopPositions` 실행 | `trips F4: does not renumber stop_order when only name changes, verified through final SQL update` |
| F5 | 맞음 | 자막 `경복궁·덕수궁·을지로·비자림`이 `·` 토큰에 묶이고, 챕터 `경복궁을,덕수궁은,을지로,비자림은`에서 `을`/`은`이 남음을 재현 | [aiLab.service.js]에 `COMMON_PLACE_SPLIT_PATTERN`(`[,/|·•・ㆍ;~→]+\|->`)을 자막·챕터에 공통 적용하고 `cleanChapterCandidate`가 `buildKoreanPlaceTokenRegex()`로 인식된 장소명 뒤 조사만 제거(`을지로` 보존) | `ai-lab extraction F5: splits middle-dot delimiters in transcript/chapters and strips particles only after recognized places` |
| F6 | 맞음 | [CommunityPage.tsx]의 `handlePublishRoute`가 요청 순번/언어 확인 없이 `fetchCommunityRoutes()` 결과를 반영함 | [communityRoutesGuard.ts]의 `createCommunityRoutesGuard`를 `useEffect([lang])`와 `handlePublishRoute` 모두에 적용해 현재 순번·언어가 일치할 때만 목록 반영 | [webConcurrency.test.js] (`CommunityPage F6: ...`) |
| F7 | 맞음 | 타임아웃된 Google `importLibrary("maps")`가 늦게 resolve되면 재시도 중인 `window.google.maps.Map`을 `StaleMap`으로 덮어씀을 재현 | [googleMaps.ts]와 [kakaoMaps.ts]에 `attemptId`와 `window.google`/`window.kakao` 객체 참조 일치 검사(`isActiveAttempt`) 추가 | [webMapLoaders.test.js] (Google·Kakao F7 2건) |
| F8 | 맞음 | Google 로더가 `LatLng`·`Places` 없이, Kakao 로더가 `services.Places` 생성자 없이 성공을 반환·캐시함을 재현 | [googleMaps.ts]에서 `Map`, `LatLng`, `places` 생성자 확인(`importLibrary("core")` 포함), [kakaoMaps.ts]에서 `Map`, `LatLng`, `services.Places` 생성자 확인 후에만 성공 resolve | [webMapLoaders.test.js] (Google·Kakao F8 2건) |
| F9 | 맞음 | `Accept-Language: en;q=1.,ko;q=0.5`에서 `q=1.`이 거부되어 `ko`를 반환함을 재현 | [requestLang.js] 정규식을 `/^q\s*=\s*(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/i`로 수정(0~1 범위 유지) | [demoLocalization.test.js] (`q=1.`, `q=0.`, `q=1.000`, `q=1.0000`, `q=1.1`) |
| M15 | 맞음 | 지도 키 부재/검증 실패 시 후보가 모두 버려져 `places: []`를 반환했고 `saveExtractedPlaces`가 `(0,0)`/null 좌표 행을 `places`에 삽입함을 재현 | [aiLab.repository.js]에서 좌표 없는/`(0,0)` 행 DB 저장 차단; [aiLab.service.js]·[aiLab.routes.js]에서 미확인 후보(`locationStatus: "unverified"`, `locationVerified: false`, `lat: null`, `lng: null`) 반환 및 미확인 ID 저장 404 차단; [AiLabPage.tsx]·[aiLabPlaceStatus.ts]·[ko.ts]·[en.ts]·[serverMessages.ts]·[contentApi.ts]에 i18n 미확인 표시·이유 안내·저장 비활성화 반영 | [aiLab.test.js] (서비스·저장소·HTTP·웹 M15 시험 4건) |

## 4회째: Codex 단독 재검수 tripflow-agy-fix4 (ef89985..62da472, 사용자 승인 상한 초과분)

검수 호출을 모두 썼다(사용자 승인분 포함). 남은 결함은 고칠지·수용할지·재설계할지 사용자 결정 대기.

| # | 지적 | 심각도 | 판정 | 근거 |
|---|---|---|---|---|
| G1 | 장소 순서가 같으면 거리 비교를 건너뛰어, 이동수단이 바뀐 후보(34.60km → 88.69km)가 저장됨 (trips.optimizer.js:2961) | 높음 | 미검증(Codex 모의 실행) | |
| G2 | 숙소가 한 곳인 날은 출발 숙소를 고정하지 않아 첫날 '숙소 → 방문지'가 '방문지 → 숙소'로 저장됨 (trips.optimizer.js:2386) | 높음 | 미검증(Codex 모의 실행) | |
| G3 | React StrictMode 개발 모드에서 첫 정리가 요청 가드를 영구 비활성화해 커뮤니티 목록이 로딩에서 멈춤 (CommunityPage.tsx:60) | 중간(개발 실행 차단) | [맞음] | main.tsx가 StrictMode. 마운트 효과 정리에서 dispose()가 active=false로 만들고, useRef 가드를 재마운트 때 재사용(communityRoutesGuard.ts) |
| G4 | 시간 초과 뒤 늦게 채워진 전역 지도 객체를 다음 호출이 바로 성공으로 반환 (googleMaps.ts:280, kakaoMaps.ts:136) | 중간 | 미검증 | |
| G5 | Google 장소 라이브러리 준비 판정에 PlacesService 미확인 (googleMaps.ts:258) | 중간 | 미검증 | |
| G6 | 같은 일차·같은 순번(1001)을 보내도 먼저 제한한 값으로 비교해 순번 재부여 (trips.repository.js:1275) | 중간 | 미검증 | |
| G7 | 접미사 목록 밖 지명 뒤 한 글자 조사 잔존('성수는', '을지로는') (aiLab.service.js:992) | 중간 | 미검증 | |
| G8 | 검증 장소가 8개면 미확인 후보 응답 슬롯 0 (aiLab.service.js:1598) | 중간 | 미검증 | |

## 4회째 결함 처리

| # | 판정 | 재현 방법 | 수정 내용(파일) | 추가한 시험 이름 |
|---|---|---|---|---|
| G1 | 맞음 | 2일 일정 1일차에 `walk` 2곳·`car` 2곳·`bus` 1곳을 두고 모의 Kakao Navi가 구간당 20km를 반환하게 실행: 재배치 후 `getDominantTransportType` 동점 순서 변화로 이동수단만 `walk`→`car`로 바뀌고 장소 순서는 동일할 때 `arePlansOrderEqual`이 거리 비교를 건너뛰어 `128.91km`가 저장됨을 `node --test`로 재현 | `arePlansOrderEqual` 우회 분기를 제거해 `shouldAutoDistribute` 시 공유 `segmentCache`로 `originalPlans` 도로 거리를 항상 비교하도록 수정 ([trips.optimizer.js](file:///home/yyy/worktrees/tripflow-agy-g/apps/api/src/modules/trips/trips.optimizer.js)) | `optimizer G1: compares road distance even when stop order is unchanged if transport mode changes` |
| G2 | 맞음 | 2일 일정 1일차에 단일 숙소를 첫 위치(`[DepartureHotel, Day1Spot]`)에 두고 `startPoint`를 `Day1Spot` 가까이에 배치해 실행: `lodgings.length >= 2` 조건 때문에 `startLodging`이 누락되어 `DepartureHotel`이 2번 위치로 밀림을 `node --test`로 재현 | `extractOriginalDayLodgingLayout`과 `optimizeDayRoute`에서 일차 유효 장소가 2개 이상이고 첫 장소가 `lodging`이면 숙소 개수와 무관하게 출발 숙소로 고정하도록 수정 ([trips.optimizer.js](file:///home/yyy/worktrees/tripflow-agy-g/apps/api/src/modules/trips/trips.optimizer.js)) | `optimizer G2: preserves departure lodging at position 1 when a day has only one lodging` |
| G3 | 맞음 | `CommunityPage.tsx` 마운트 효과 정리에서 `routesGuardRef.current.dispose()`가 `active = false`로 만든 뒤 React StrictMode 재마운트에서 `activate()`가 호출되지 않아 후속 `begin()` 토큰의 `isCurrent()`가 영구 `false`임을 `node --test`로 재현 | `createCommunityRoutesGuard`에 `activate()` 추가 ([communityRoutesGuard.ts](file:///home/yyy/worktrees/tripflow-agy-g/apps/web/src/lib/communityRoutesGuard.ts)) 및 `CommunityPage.tsx` 마운트 효과에서 `routesGuardRef.current.activate()` 호출 ([CommunityPage.tsx](file:///home/yyy/worktrees/tripflow-agy-g/apps/web/src/pages/CommunityPage.tsx)) | `CommunityPage G3: StrictMode cleanup and re-mount reactivates the routes guard while keeping pre-cleanup tokens invalid` |
| G4 | 틀림 | Google/Kakao 로더에서 1차 호출 타임아웃 후 (1) 불완전 전역 객체(`Map`만 존재 / `services: {}`)를 채워 재호출하면 새 `<script>`를 주입해 재시도하며 성공으로 반환하지 않고, (2) 모든 필수 생성자(`Map`, `LatLng`, `places.PlacesService` / `services.Places`)가 갖춰진 완전 전역 객체를 채워 재호출하면 중복 `<script>` 주입 없이 유효 SDK를 반환함을 모의 DOM 실행으로 확인(정상 빠른 반환 계약이며 F8 재시도 시험도 이에 의존) | 코드 변경 없음 | - |
| G5 | 맞음 | `window.google.maps.places`에 `AutocompleteService`만 있고 `PlacesService`가 없는 상태로 `loadGoogleMaps()`를 호출했을 때 거부되지 않고 성공 resolve됨을 `node --test`로 재현 | `hasGooglePlacesReady`가 `typeof places.PlacesService === "function"`을 필수로 검사하도록 수정 ([googleMaps.ts](file:///home/yyy/worktrees/tripflow-agy-g/apps/web/src/lib/googleMaps.ts)) | `map loaders G5: Google loader requires places.PlacesService constructor before resolving ready` |
| G6 | 맞음 | `stop_order = 1001`인 단일 장소에 같은 `dayNumber`와 같은 `stopOrder: 1001`을 보내 `updateTripStop`을 실행했을 때 `maxInsertableOrder(1)`로 먼저 클램프한 뒤 비교해 재번호화 SQL이 실행되고 `stop_order`가 `1`로 바뀜을 `node --test`로 재현 | 같은 일차에서 명시적 `stopOrder`가 현재 `currentStopOrder`와 같으면 클램프와 재번호화를 건너뛰도록 수정 ([trips.repository.js](file:///home/yyy/worktrees/tripflow-agy-g/apps/api/src/modules/trips/trips.repository.js)) | `trips G6: does not clamp or renumber stop_order when same day and same stopOrder (1001) are sent` |
| G7 | 맞음 | 챕터 `["01. 성수는", "02. 을지로는", "03. 홍대를", "04. 명동은", "05. 성수에", "06. 북촌한옥마을", "07. 을지로", "08. 제주도", "09. 우도"]` 입력 시 비접미사 지명 뒤 `는`/`를`/`은`/`에`가 남음을 `node --test`로 재현 | `cleanChapterCandidate`에 `stripUnrecognizedChapterParticle`을 추가해 비접미사 3글자 이상 토큰에서 받침 규칙에 맞는 `은`/`는`/`을`/`를` 및 `에`만 제거하고 `을지로`·`제주도`·`우도`·`북촌한옥마을`은 보존하도록 수정 ([aiLab.service.js](file:///home/yyy/worktrees/tripflow-agy-g/apps/api/src/modules/ai-lab/aiLab.service.js)) | `ai-lab extraction G7: strips single-char topic/object/location particles from non-suffix chapter place names while preserving endings` |
| G8 | 맞음 | 검증 가능 장소 8개와 미확인 후보 2개를 포함한 영상으로 `analyzeYoutubeVideo` 실행 시 `remainingSlots = Math.max(0, 8 - 8) = 0`으로 인해 미확인 후보 배열이 `[]`로 잘림을 `node --test`로 재현 | `unverifiedPlaces` 상한을 `remainingSlots` 대신 독립 상한 `8`(`.slice(0, 8)`)로 변경해 검증 장소 8개 저장 시에도 미확인 후보를 응답에 포함하도록 수정 ([aiLab.service.js](file:///home/yyy/worktrees/tripflow-agy-g/apps/api/src/modules/ai-lab/aiLab.service.js)) | `G8: analyzeYoutubeVideo still includes unverified candidates even when 8 verified places are saved` |
