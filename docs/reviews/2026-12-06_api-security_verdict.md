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
