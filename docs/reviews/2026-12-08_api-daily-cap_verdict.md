# 2026-12-08 앱 일일 API 상한 검수 판정표

- 대상: `f9e9fb2..5f3f75c` (agy/g-fixes) — `apps/api/src/lib/apiUsageCap.js`, `apps/api/test/apiUsageCap.test.js`, `env.js`, `aiLab.service.js`, `trips.optimizer.js`, `.env.example`, `README.md`
- 검수 도구: Codex `gpt-6.2-sol` high (depth standard), agy `gemini-4-neon-medium`. 이중 검수 1회 = 이 변경의 2회째까지 사용. 남은 1회는 판정표·README 정정에 대한 이중 검수(tripflow-extractor-shots, 문서 검수)로 사용: Gemini 계산(#4), README 대체 경로 문구(#7), 자정 경계(#8), Redis 새 의존 경로(#5), Routes 복제(#13), 일본 캡션 지적을 확인해 반영.
- 래퍼 종료 코드 3은 같은 작업 폴더에서 돌던 스크린샷 작업이 `docs/screenshots/extractor.png`를 바꾼 탓이다(검수 도구가 쓴 것 아님, `git status`로 확인).
- 작성자 검증: `npm test` 146/146, web `tsc` 통과, 기존 assert 삭제·skip 없음, 옛 호출 코드(f9e9fb2)에 새 모듈만 넣으면 통합 테스트 2건 실패.

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| 1 | 브라우저 `PlacesService.textSearch()`가 서버 상한 밖에서 호출됨 (Codex, `apps/web/src/lib/googleMaps.ts:557`) | [맞음] | 브라우저 키로 Maps JS Places를 직접 부름. 이번 계약은 서버 호출 4곳이 대상이었으나 "유료로 넘어가지 않기" 목표에는 빈틈 | 정책 질문으로 사용자에게 올림(서버 프록시로 옮기거나 콘솔 쪽 보호에 의존). 1차 보호는 무료 체험 계정(업그레이드 전 자동 청구 없음) |
| 2 | 상한 초과 뒤에도 Redis INCR 계속 증가, 테스트가 3을 기대 (Codex, agy, `apiUsageCap.js:139`, test:140) | [맞음] | 코드 확인. 다만 외부 호출은 막히므로 과금·동작 영향 없음 | 수정 안 함(동작 영향 없음). 다음 정리 때 Lua 원자 연산 후보 |
| 3 | 첫 INCR 뒤 EXPIRE 실패 시 TTL 없는 키 잔류 (Codex, agy) | [맞음] | 키에 태평양 날짜가 들어 있어 다음 날은 새 키를 씀. 남는 것은 Redis 키 하나뿐 | 수정 안 함(동작 영향 없음) |
| 4 | Redis 장애 시 메모리로 0부터 다시 세어 하루 최대 2배 허용 (Codex, agy) | [맞음] | 코드 확인. Places·Geocoding·Routes 기본값은 floor(월 한도/31)보다 낮아 31일 달에 장애 하루 2배여도 월 한도 안(4800/5000, 9600/10000, 4800/5000). 그러나 Gemini 기본값 200(=6200/31)과 상한을 천장까지 올린 설정은 31일 달 하루 2배 시 월 한도를 넘음(예: 32×200=6400>6200). 2차 검수(tripflow-extractor-shots)에서 계산 오류 정정 | 코드 수정 안 함(Gemini 키 없음). README에 '상한은 안전장치이며 과금 보장이 아님'을 명시 |
| 5 | Redis 클라이언트에 `error` 리스너·시간 제한 없음 (Codex, agy) | [맞음] | `src/database/redis.js`는 변경 전부터 같음. 다만 이번 변경으로 세션 저장소가 memory여도 `REDIS_URL`이 있으면 외부 API 호출 전에 Redis 응답을 기다리는 새 의존 경로가 생김(요청 단위 대기 제한 없음, `apiUsageCap.js:135`) | 다음 작업 메모: error 리스너와 요청 단위 대기 제한 |
| 6 | Gemini 월 무료 한도 6200의 근거 없음 (Codex) | [판단] | 저장소에 근거 없음, 확인 못 함. 현재 `GEMINI_API_KEY`가 비어 있어 호출 자체가 없음 | 키를 넣기 전에 실제 무료 한도 확인 필요로 기록 |
| 7 | Places 상한 소진 시 Geocoding을 호출해 키 없음 경로와 결과가 다름 (Codex, `aiLab.service.js:1436`) | [맞음] | 동작은 유지(Geocoding은 변경 전에도 Places 실패 시 대체 경로였고 자체 상한 300을 거침). 그러나 README의 '키 없음과 같은 대체 경로' 문구는 틀림 | README에 서비스별 차단 범위와 Geocoding 대체 경로를 명시(Places와 Geocoding 상한을 함께 낮춰야 Google 장소 조회가 모두 꺼짐) |
| 8 | 날짜 키를 Redis 대기 전에 정해 자정 직후 요청이 전날로 집계 (Codex) | [맞음] | 자정 경계 사례. Redis가 실패해 메모리로 넘어간 늦은 전날 요청은 `pruneOldMemoryKeys`로 새 날짜 메모리 계수까지 지울 수 있어 오차가 한 건으로 제한되지는 않음(2차 검수 정정). Redis 장애와 자정이 겹칠 때만 발생 | 수정 안 함, 다음 정리 후보 |
| 9 | `SESSION_STORE=redis`이고 `REDIS_URL`이 없으면 상한은 메모리 계수 (Codex, `env.js:74`) | [맞음] | 현재 로컬 `.env`에는 `REDIS_URL`이 있어 해당 없음(키 이름만 확인) | 수정 안 함, README 운영 메모 후보 |
| 10 | 테스트가 셸의 `REDIS_URL`·`API_DAILY_CAP_*`, 가짜 DB 풀을 고정·복원하지 않음 (Codex, agy) | [맞음] | `test/helpers/testEnv.js`는 dotenv만 끄고 두 변수는 비우지 않음. 현재 셸에는 없어 146/146 통과 | 수정 안 함(현재 동작 영향 없음), 다음 정리 후보 |
| 11 | 상한 소진 뒤 반환값·저장 경로를 단언하지 않음, `places.length >= 1` (Codex, agy) | [맞음] | 더 엄격한 검증 요구. 기존 기준을 낮춘 것은 아님(신규 테스트) | 수정 안 함 |
| 12 | Redis 대체 경로·소수 입력·fetch 예외 테스트 없음 (agy, Codex) | [맞음] | 테스트 누락. 동작 결함 아님 | 수정 안 함 |
| 13 | `API_DAILY_CAP_*` 이름이 `env.js`와 미사용 `spec.envVar` 두 곳에 있음, Routes 대체 결과 복제 (Codex, agy) | [맞음] | `envVar`는 어디서도 읽지 않음(grep 확인). `trips.optimizer.js:469`(키 없음)와 `:480`(상한 소진)이 같은 대체 객체를 각각 만듦 | 구조 규칙 7에 따라 다음 정리 때 미사용 `envVar` 제거와 Routes 대체 결과를 함수 하나로 합침 |
| 14 | 상한 우회 서버 호출 경로 (agy) | [맞음: 결함 없음] | `src` 전체 grep에서 googleapis·generativelanguage 호출 4곳 모두 상한 경유 | — |

기준 완화: 기존 테스트·임계값·검사기 설정을 느슨하게 한 곳은 두 검수 모두 발견하지 못함(Codex 명시). 신규 테스트의 약한 단언(#2, #11)은 기존 기준 완화가 아니라 신규 테스트의 엄격도 문제로 분류.

## 후속 정리 결과 (2026-12-08, agy 893da02)

- #2·#3: Redis 계수를 Lua EVAL 하나로 원자화(상한 미만일 때만 INCR, TTL 없으면 48h 복구). 실제 로컬 Redis에서 상한 2로 4회 호출 → 허용 2회·차단 2회, 값 2, TTL 172800 확인(시험 키 삭제).
- #4: Redis 성공 때마다 메모리에 고수위 기록, 장애 시 0부터 다시 세지 않음. 다중 서버 미합산 한계는 README에 유지.
- #5: 상한 확인용 Redis 호출 500ms 제한, `redis.js`에 error 리스너.
- #8: 메모리 대체 때 날짜 재계산, 새 날짜 키를 지우지 않음.
- #10~#12: testEnv에서 REDIS_URL·API_DAILY_CAP_* 제거, 통합 테스트 상태 복원, 상한 소진 뒤 결과·저장 경로 source 단언, 소수·fetch 실패·TTL 정확값 테스트.
- #13: 미사용 envVar 제거, Routes 대체 결과를 `buildHeuristicRouteSegment()` 하나로 통합(저장 payload에 `source` 필드가 추가됨).
- 삭제된 assert 3개는 모두 더 엄격한 단언으로 대체(3→2는 계약 변경, ≥86400→=172800, ≥1→기대 목록). 고치기 전 실패한 새 테스트 9건(agy 보고, 이름은 커밋과 작업 기록에 있음). `npm test` 154/154, web tsc 통과(직접 확인).
- #6: Gemini 무료 한도는 공식 표에 없음(aistudio.google.com/docs/rate-limits), 무료 등급은 과금되지 않음 → README에 결제 미연결 프로젝트에서 키를 만들라는 안내 추가. 6200 숫자 자체는 근거가 없어 앱 쪽 안전장치로만 설명.
