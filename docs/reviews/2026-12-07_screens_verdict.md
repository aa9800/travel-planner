# 판정표: tripflow-screens (ba4732d..a69d3aa)

- 대상: 390px Write 버튼 중복 수정(global.css), README Screenshots 절, 캡처·API 확인 스크립트(tools/screenshots/), 스크린샷 5장. 작성 agy, 판정 Claude.
- 검수: dual-review.sh 1회(Codex gpt-6.2-sol high depth standard + agy gemini-4-neon-medium), 둘 다 결과 있음 → 이 작업의 2회째까지 사용. 남은 1회.
- CSS 순서 변경에 대한 지적은 두 검수 모두 없음. Claude가 실제 서버에서 390·1440px 캡처로 Write 버튼 1개씩 확인.

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| S1 | README:85 "maps do not render"가 새 11행(약도 대체)과 모순 (agy) | [맞음] | README 85행 원문 확인, 웹은 SchematicRouteMap으로 대체 | 85행 수정 |
| S2 | README:11 미확인 후보 설명은 후보를 찾았을 때만 성립 (Codex) | [맞음] | 추출 실패 시 후보 없음 | 조건 문구 추가 |
| S3 | extractor.png가 1440×1150으로 캡처됨, 뷰포트 복원 누락 (agy) | [맞음] | `file` 결과 1440x1150, capture-all.mjs:344 이후 setViewport 없음 | 다시 캡처 |
| S4 | capture-all.mjs가 로컬 global.css를 DOM에 주입해 실제 서빙과 다른 화면을 캡처 (agy·Codex) | [맞음] | capture-all.mjs:139-149, 서버가 다른 폴더에서 떠 있어 쓴 우회 | 스크립트를 저장소에서 제거, 서버를 작업 폴더에서 띄워 주입 없이 다시 캡처 |
| S5 | 두 스크립트가 API 상태·버튼 수·추출 완료를 단언하지 않고 종료 코드 0 (agy·Codex) | [맞음] | verify-api.mjs:64-230, capture-all.mjs:157-410 | 저장소에서 제거(일회성 도구). 확인 결과는 Claude가 출력과 화면으로 따로 검증함 |
| S6 | Chrome 프로필·쿠키 디스크 저장, 예측 가능한 시험 비밀번호, 리디렉션 미제한, 오류 URL 출력, --no-sandbox, 빈 catch, CDP 제한 시간 (Codex·agy) | [판단] | 로컬 일회성 도구의 견고성 문제. 저장소에서 제거하면 배포 대상이 아님 | 저장소에서 제거 |
| S7 | 시험 사용자·여행 데이터 미정리, 외부 YouTube 의존 (agy·Codex) | [판단] | 로컬 개발 DB 한정 | 수용, 기록만 |
