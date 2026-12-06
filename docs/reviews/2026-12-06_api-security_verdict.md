# 판정표: API 보안·DB 초기화 변경 (2026-12-06)

- 대상: `feat/tripflow-ui` 범위 `2d4e341..62ded8d` 중 API·SQL·compose·tools 파일
- 검수: Codex `gpt-6.2-sol` high(standard) + agy `gemini-4-neon-medium`. 이 변경의 1회째 이중 검수(2회 사용, 남은 1회).
- 래퍼 종료 코드 3: 검수 중 작성자가 웹 파일(`global.css`, `LoginPage.tsx`)을 커밋해서 작업 폴더가 바뀜. 두 커밋 모두 작성자 파일만 들어 있음을 확인.
- 결과 위치: `~/codex-review.md` "tripflow-api-security" 14:11 절, `~/agy-reviews/20261206-141130_tripflow-api-security_7770.md`

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| 1 | 013과 시드 도구가 지운 관리자 `users.id=2009`를 좋아요·북마크·댓글에서 참조해 빈 볼륨 초기화가 외래 키로 실패 (Codex·agy) | 맞음 | `013:49,53,57`의 `(…,2009,…)` 직접 확인, 010의 고정 관리자 삽입은 제거됨 | `34e1b21`: 로그인 불가 데모 계정 2009를 `INSERT IGNORE`로 추가 |
| 2 | 즐겨찾기를 소유권으로 인정 + `saveCommunityPlace`가 공개 여부 미검사 → 비공개 장소 열람(IDOR) (Codex·agy) | 맞음 | `places.repository.js:62`, `community.repository.js:1186` 확인 | API 수정 트랙(시험 먼저) |
| 3 | `importCommunityRoute`에 게시 상태 조건 없음 (Codex·agy) | 맞음 | `community.repository.js:625-634` 확인 | API 수정 트랙 |
| 4 | 004의 `TABLE_SCHEMA='travel'`, 001의 `CREATE DATABASE travel` (Codex·agy) | 맞음 | 직접 확인 | `34e1b21`: `DATABASE()`로 바꾸고 001의 DB 생성 제거 |
| 5 | `getPlaceDetail`이 숫자가 아닌 ID도 `Number()`로 바인드 (agy) | 맞음 | `places.repository.js:102` 확인 | API 수정 트랙 |
| 6 | 가짜 DB가 트랜잭션 경계·게시 조건을 검증하지 못함, 로그인 시험이 실제 `blocked`를 빠뜨림, env 시험이 로컬 `.env`에 영향받음 (Codex·agy) | 맞음 | `fakeDb.js:17`, `authLogin.test.js:30`, 스키마 ENUM 확인 | API 수정 트랙 |
| 7 | 장소 공개 판정이 'user'만 비공개로 보는 fail-open (Codex·agy) | 맞음 | `places.access.js:5` | API 수정 트랙(허용 목록) |
| 8 | 가져오기 복제가 URL 미검증·트랜잭션 밖 조회·제목 길이 초과 (Codex·agy) | 맞음 | `community.repository.js:625-788` | API 수정 트랙 |
| 9 | yt-dlp: 공백 `YT_DLP_PATH`, 타임아웃 없음, 오류 삼킴, 원본 URL 저장 (Codex·agy) | 맞음 | `aiLab.service.js:20,211-249,844` | API 수정 트랙 |
| 10 | 도구의 빈 `MYSQL_*`, `requireEnv` 공백 통과 (Codex·agy) | 맞음 | `tools/db-config.mjs:3`, `env.js:12` | 도구는 `34e1b21`, `env.js`는 API 수정 트랙 |
| 11 | 초기화가 일부만 적용돼도 상태 확인이 정상 표시 (Codex) | 맞음 | 상태 확인이 `mysqladmin ping`뿐 | `34e1b21`: 초기화 완료 표식 파일을 상태 확인 조건에 추가 |
| 12 | `00-apply-sql.sh`에 실행 비트가 있으면 함수 미정의 (agy, 추측) | 틀림 | `git ls-files -s` 모드 `100644`, 엔트리포인트가 source함 | `set -e`만 제거(엔트리포인트가 이미 실패 시 중단) |
| 13 | 오류 상태 코드가 600 이상이면 `RangeError` (agy) | 맞음 | `app.js:48` | API 수정 트랙 |
| 14 | `getTripDetail`이 `ts.place_id`를 고르지 않음 (agy) | 맞음 | `trips.repository.js:623-658` | API 수정 트랙 |
| 15 | URL 255자 초과 처리(자르기·미제한) (Codex·agy) | 맞음 | `aiLab.repository.js:99`, `trips.repository.js:947` | API 수정 트랙(초과는 null) |
| 16 | 제공자 ID 조회가 비공개 복제본을 먼저 골라 404 (Codex) | 맞음 | `places.repository.js:126` | API 수정 트랙 |
| 17 | 기존 DB의 고정 관리자 해시·이전에 가져온 일정의 공유 장소는 남음 (Codex) | 판단 | 공개 데모는 compose의 새 볼륨만 쓰고, 옛 로컬 DB는 버림 | 고치지 않음. README에 새 볼륨 사용을 명시 |
| 18 | `publishCommunityRoute`의 `if (false)` 검사 꺼짐 (Codex·agy) | 판단 | 기준 커밋부터 있던 제품 동작(빈 일정 공유 허용) | 이번 범위 밖, 기록만 |
| 19 | 자막 URL 요청에 목적지 검증 없음 (Codex, 추측) | 판단 | 기준 커밋부터 있음, URL은 yt-dlp가 돌려준 YouTube 메타데이터 | 이번 범위 밖, 기록만 |
| 20 | API 예제 설정의 DB 사용자가 compose와 다름 (Codex) | 맞음 | `.env.example:10-11` | API 수정 트랙에 추가 지시 |

## 3회째: Codex 단독 재검수 `tripflow-api-fix` (범위 0b1a600..HEAD, gpt-6.2-sol high)

이 변경에 쓸 수 있는 마지막 검수 호출이다. 아래 수정은 더 이상 재검수하지 않는다.

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| R1 | /my/summary가 즐겨찾기 장소를 가시성 조건 없이 반환(Codex) | [판단] | 본인이 볼 수 있을 때 저장한 장소의 이름·좌표를 본인에게만 다시 보여 준다. 새로 노출되는 정보가 없다 | 수용 |
| R2 | AI 추출이 이름·주소만으로 다른 사용자의 비공개 장소를 재사용(Codex) | [맞음] | `aiLab.repository.js` findExistingPlace에 source_type 조건이 없었다 | 공개 source(`seed`,`ai-lab`)만 재사용하게 고침, 시험 `review6` 추가 |
| R3 | 즐겨찾기 저장의 권한 확인과 INSERT 사이 경쟁 상태(Codex) | [맞음] | 두 쿼리가 분리돼 있다. 관리자가 정확히 그 사이에 숨겨야 생기는 일이다 | 수용(영향 작음) |
| R4 | 경로 가져오기에서 읽기와 INSERT…SELECT의 스냅샷 차이(Codex) | [맞음] | 동시 수정이 있을 때만 생기는 이론상 문제 | 수용 |
| R5 | 제공자 ID 후보를 20개로 자른 뒤 가시성 판정(Codex) | [맞음] | 같은 provider_place_id 행이 21개 이상일 때만 영향 | 수용 |
| R6 | Redis 장애 시 공개 장소 조회도 500(Codex) | [맞음] | 쿠키가 있으면 세션을 먼저 읽는다. Redis가 죽으면 로그인 전체가 안 되는 구조라 영향이 같다 | 수용 |
| R7 | 예전에 저장한 유튜브 URL은 읽을 때 정규화하지 않음(Codex) | [맞음] | 새 DB에는 예전 행이 없다 | 수용 |
| R8 | 기존 볼륨에는 완료 표식이 없어 unhealthy(Codex) | [틀림] | mysql 서비스는 이번에 처음 compose에 들어갔다. 이전 볼륨이 없다 | 처리 없음 |
| R9 | 013의 INSERT IGNORE가 id 2009 충돌을 숨김(Codex) | [판단] | 초기화는 빈 볼륨에서만 돈다 | 수용 |
| R10 | db-config가 비밀번호 앞뒤 공백까지 잘라냄(Codex) | [맞음] | API는 원문을 쓰므로 같은 설정에서 도구만 인증 실패할 수 있다 | 원문 반환으로 고침, `test/dbConfig.test.js` 추가 |
| R11 | 가져오기의 SQL URL 정규식이 API 파서와 다름(Codex) | [맞음] | 드문 형식(`https:example.com`)에서만 차이 | 수용 |
| R12 | URL 길이를 UTF-16 단위로 셈(Codex) | [맞음] | 비BMP 문자가 든 URL에서 255자 근처일 때만 더 엄격하다(안전한 쪽) | 수용 |
| R13 | testEnv의 `\|\|=`가 공백 값을 유지(Codex) | [판단] | 시험 실행 환경 문제이고 현재 시험은 통과 | 수용 |
| R14 | yt-dlp 타임아웃 시험이 실제 프로세스 종료를 검증하지 않음(Codex) | [맞음] | 시험 보강 제안 | 수용 |
| R15 | 오류 처리 하한 400 경계 시험 없음(Codex) | [맞음] | 시험 보강 제안 | 수용 |
| R16 | 00-apply-sql.sh의 set -e 제거(Codex) | [맞음] (정정) | 처음에는 공식 진입점이 `set -eo pipefail` 상태에서 source한다고 기억에 기대어 [판단]으로 두었다. Docker 검증에서 실제 실행 경로가 달라 `docker_process_sql`이 없었고, SQL이 실패해도 컨테이너가 healthy로 보고되었다 | 스크립트에 `set -eo pipefail`과 `docker_process_sql` 대체 경로를 넣고 볼륨을 다시 만들어 확인(trips 10, routes 10, places 58) |

시험: `npm test -w @travel/api` 59/59 통과(새 시험 2개 포함).
