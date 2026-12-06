# 판정표: 홈 사진·슬라이드 복원 (`tripflow-web-photos`)

- 대상: ae99642..5fc4b2e (DestinationSlides.tsx, HomePage.tsx, global.css 끝부분, en/ko.ts)
- 검수: Codex(gpt-6.2-sol high) + agy(gemini-4-neon-medium) 이중 검수 1회 = 2회. 래퍼 종료 코드 3은 검수 중 작성자가 다른 파일을 커밋해서 생겼고, agy가 쓴 파일은 없다.
- 남은 1회: 수정분 Codex 단독 재검수.

| # | 지적(출처) | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| 1 | 마우스·포커스가 한 상태(isHeld)를 덮어써 자동 넘김이 잘못 재개(Codex, agy) | [맞음] | onMouseLeave와 onBlur가 같은 setter를 썼다 | isHovered/isFocused로 분리 |
| 2 | 목록이 줄면 범위 밖 인덱스가 한 번 렌더(Codex, agy) | [맞음] | setActive(0)이 렌더 뒤 효과에서 돈다 | 렌더 시점 `shown` 계산 |
| 3 | `.ticket > .flow-line`이 적용 안 됨(agy) | [맞음] | FlowLine은 nav 안에 ol을 렌더, 화면에서 위 테두리에 붙어 보였다 | `.ticket .flow-line` |
| 4 | `.lab-hero__input` 66% 제한으로 폼이 좁아짐(Codex, agy) | [맞음] | 961~1200px에서 버튼이 밀린다 | 제목만 62%, 폼은 전체 폭에 반투명 종이 배경 |
| 5 | 빈 상태 판단이 사진 있는 경로 수 기준, 빈 문구가 예시 슬라이드와 모순, 예시도 "공유된 경로" 라벨(Codex, agy) | [맞음] | HomePage가 slides.length로 판단 | routes.length로 판단, 문구 수정, 예시 라벨 분리 |
| 6 | 라이브 영역에 aria-atomic 없음(Codex 추측, agy) | [맞음] | 바뀐 노드만 읽힐 수 있다 | aria-atomic="true" |
| 7 | 600px 이하에서 슬라이드 목록 숨김(Codex, agy) | [맞음] | 계약의 목록 선택이 모바일에 없다 | 번호 버튼 목록으로 표시 |
| 8 | 601~960px 목록 구분선 어긋남(agy) | [맞음] | li+li 규칙 덮어씀 | nth-child 규칙 추가 |
| 9 | 슬라이드 1개일 때 의미 없는 버튼(agy) | [맞음] | | 2개 이상일 때만 표시 |
| 10 | reduced-motion 첫 렌더에 한 번 재생 상태(agy) | [맞음] | 초기값 false | 초기값을 matchMedia로, 없으면 false |
| 11 | 긴 제목이 설명 상자를 넘침(Codex) | [맞음] | | overflow-wrap: anywhere |
| 12 | 로딩 문구가 화면에서 사라지고 aria-busy 안에 있음(Codex) | [맞음] | | 보이는 상태 문구로 복원, 자리 상자는 aria-hidden |
| 13 | 견본 사진에 대체 텍스트 없음(Codex) | [판단] | 사진은 장식이고 같은 내용이 제목으로 읽힌다. 실제 경로 사진은 내용이 미리 정해지지 않는다 | 처리 없음 |
| 14 | 견본 설명이 사진과 다를 수 있음(Codex 추측) | [틀림] | 작성자가 사진 8장을 내려받아 직접 보고 설명을 맞췄다 | 처리 없음 |
| 15 | 기준 완화 없음, ko/en 키 일치(agy) | [맞음] | | |

## 3회째: Codex 단독 재검수 `tripflow-web-photos-fix` (8615cb2..d778e8d)

| # | 지적 | 판정 | 근거 | 처리 |
|---|---|---|---|---|
| F1 | 포커스된 버튼이 슬라이드 수 감소로 사라지면 isFocused가 true로 남음 | [판단] | 홈은 경로 목록을 한 번만 받아 슬라이드 수가 바뀌지 않는다. 지금 화면에서는 생기지 않는 경로 | 수용 |
| F2 | 경로는 있는데 사진이 모두 비면 예시 안내 문구가 빠짐 | [판단] | API는 thumbnail_url이 없으면 테마 사진을 넣으므로 imageUrl이 비지 않는다(`content.repository.js` getHomeContent) | 수용 |

남은 검수 호출 없음. 동작을 깨는 결함은 남지 않았다.
