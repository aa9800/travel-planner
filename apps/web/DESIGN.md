---
name: TripFlow Web
description: Field-notebook paper and metro-map day lines for turning YouTube travel videos into map-checked itineraries.
colors:
  paper: "#f3f0e8"
  paper-sunk: "#e9e4d8"
  paper-raised: "#fbfaf6"
  paper-bright: "#fffdf8"
  rule: "#d8d1c2"
  rule-strong: "#b9b09c"
  ink: "#1c2733"
  ink-soft: "#46515d"
  ink-faint: "#616a74"
  ink-on: "#f6f3ea"
  shell-soft: "#2a3746"
  day-1-vermilion: "#e0531f"
  day-2-cobalt: "#2f5fd0"
  accent-ink: "#2450b8"
  day-3-pine: "#2e8b57"
  day-4-plum: "#9c3fb5"
  day-5-saffron: "#e8a317"
  day-6-teal: "#0e8c8c"
  danger: "#b3261e"
  danger-soft: "#fbe5e1"
  ok: "#1f6b41"
  ok-soft: "#e1efe5"
  warn: "#8a5d00"
  warn-soft: "#f8edd2"
typography:
  display:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "clamp(2.1rem, 4.8vw, 4.1rem)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  headline:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "clamp(1.75rem, 2.6vw, 2.35rem)"
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: "-0.03em"
  title:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  body:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "0.96875rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: '"ss06", "tnum" 0'
  button:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "0.92rem"
    fontWeight: 700
    lineHeight: 1.5
  label:
    fontFamily: '"Pretendard Variable", Pretendard, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.5
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  pill: "999px"
spacing:
  dot-grid: "16px"
  card-padding: "18px"
  sheet-padding: "20px 22px"
  section-gap: "24px"
  topbar-height: "56px"
  container-max: "1320px"
  container-wide: "1560px"
  container-xl: "1720px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-on}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.shell-soft}"
  button-secondary:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-paper:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    fontSize: "0.96875rem"
    fontWeight: 700
    rounded: "{rounded.md}"
    padding: "0 22px"
    height: "46px"
  button-paper-hover:
    backgroundColor: "{colors.paper}"
  day-chip:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    fontSize: "0.78rem"
    fontWeight: 800
    rounded: "{rounded.pill}"
    padding: "2px 8px 2px 4px"
  card-sheet:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "18px"
  input-field:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "46px"
  topbar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-on}"
    height: "56px"
  nav-link:
    textColor: "color-mix(in srgb, var(--ink-on) 72%, transparent)"
    hoverTextColor: "{colors.ink-on}"
    activeTextColor: "{colors.ink-on}"
    fontSize: "0.9rem"
    fontWeight: 600
    padding: "0 14px"
  lang-toggle-active:
    backgroundColor: "{colors.ink-on}"
    textColor: "{colors.ink}"
    fontSize: "0.8rem"
    fontWeight: 700
    rounded: "6px"
    height: "28px"
    padding: "0 10px"
---

# Design System: TripFlow Web

## Overview

**Creative North Star: "The Field-Notebook Metro Map"**

TripFlow 웹(`apps/web`)은 여행 유튜브 영상에서 장소를 뽑아 일차별 지도 일정으로 엮는 작업형(Operate) 화면이다. 시각 언어는 여행자의 수첩(종이 지면과 잉크 활자, 1px 헤어라인 구분선)과 지하철 노선도(4단계 흐름 레일과 6개 일차 노선 색상)의 교차점에 놓여 있다.

전체 화면은 회색기가 감도는 따뜻한 종이 지면(`--paper`) 위에 놓이고, 최상단 앱 셸만 깊은 청흑색 잉크(`--shell` / `--ink`)로 고정해 탐색 기준점을 만든다. 홈 첫 화면은 사용자 결정(user decision 2026-12-06, "이미지 살리면서 더 여행스럽게")에 따라 떠 있는 유리 카드 없이 풀블리드 밴 여행 사진 히어로(`.home-hero`)로 시작하며, 바로 아래 4단계 `FlowLine` 밴드·인기 코스 슬라이드·`SampleDayBoard`부터 수첩 지면과 노선도 문법으로 이어진다. 카드와 작업 시트는 유리 효과나 무거운 그림자 대신 한 톤 밝은 종이(`--paper-raised`)와 얇은 경계선(`--rule`), 작업 영역의 도트 그리드(`--dot-grid`)로 층위를 나눈다.

**Key Characteristics:**
- 따뜻한 종이 4단계(`--paper-sunk` → `--paper` → `--paper-raised` → `--paper-bright`)와 청흑색 잉크 3단계(`--ink` / `--ink-soft` / `--ink-faint`)의 명도 대비.
- 4단계 제품 흐름(`Extract places → Arrange days → Check the route → Share`)을 하나의 노선과 정류장 원으로 그리는 `FlowLine` 시그니처 패턴.
- 6개 채도 높은 일차 노선(`--d1`~`--d6`)과 숫자 정렬용 `tabular-nums`를 결합한 일정·지도 표기.
- `Pretendard Variable` 단일 서체 가족으로 영문(기본)과 한국어(토글)를 일관되게 처리.

## Colors

종이·잉크 중립 축이 화면 면적의 대부분을 차지하고, 버밀리온(`--d1` / `--focus`)과 6개 일차 노선 색상이 상태·경로·포커스 신호를 담당한다. 모든 정규 색상 값은 상단 프론트매터와 `apps/web/src/styles/global.css` `:root`에 정의되어 있다.

### Primary
- **Field Ink** (`--ink` / `--shell`): 기본 본문 활자, 상단 셸 바 배경, 주 액션 버튼(`button--primary`) 채움에 사용한다.
- **Vermilion Line 1 / Focus** (`--d1` / `--focus`): 1일차 노선, 상단 네비게이션 활성 하단 표시, `FlowLine` 진행 노선, 전역 키보드 포커스 링(`:focus-visible`)과 입력 커서(`caret-color`)에 사용한다.

### Secondary
- **Cobalt Line 2 / Accent** (`--d2` / `--accent`, 진한 텍스트용 `--accent-ink`): 2일차 노선과 보조 강조·링크 계통에 사용한다.
- **Pine Line 3** (`--d3`): 3일차 노선 및 일차 도트.
- **Plum Line 4** (`--d4`): 4일차 노선 및 일차 도트.
- **Saffron Line 5** (`--d5`): 5일차 노선, 그리고 `::selection` 텍스트 선택 하이라이트(45% 투명도 혼합).
- **Teal Line 6** (`--d6`): 6일차 노선 및 저장/완료 배지 텍스트.

### Neutral
- **Field Paper** (`--paper`): 전역 페이지 배경(`html`, `body`, `.app-shell`).
- **Sunk Paper** (`--paper-sunk`): 도트 그리드 작업 밴드(`.home-sample`), 비활성·보조 아이콘 배경, 썸네일 플레이스홀더.
- **Raised Paper** (`--paper-raised`): 시트·카드·입력 필드·커뮤니티 레일 표면.
- **Bright Paper** (`--paper-bright`): 어두운 히어로 위 밝은 종이 버튼(`.button--paper`)과 슬라이드 태그 표면.
- **Hairline Rule / Strong Rule** (`--rule` / `--rule-strong`): 1px 구분선, 입력 테두리, 점선 빈 상태 박스, 얇은 스크롤바 썸(`scrollbar-color`).
- **Soft Ink / Faint Ink** (`--ink-soft` / `--ink-faint`): 보조 설명문(`--ink-soft`), 메타데이터·타임스탬프·힌트(`--ink-faint`).
- **Ink On** (`--ink-on`) & **Shell Soft** (`--shell-soft`): 어두운 상단 셸 바 위 텍스트와 보조 컨트롤 배경/구분선.

### Semantic
- **Danger** (`--danger` / `--danger-soft`): 오류 피드백 배너(`.form-feedback--error`, `.status-banner--error`)와 삭제 액션.
- **OK** (`--ok` / `--ok-soft`): 성공 배너(`.form-feedback--success`)와 저장 완료 상태 배지.
- **Warn** (`--warn` / `--warn-soft`): 주의·경고 상태 토큰(`.form-feedback--warn`, 미검증 추출 결과 등).

### Named Rules
**The Paper-First Rule.** 종이(`--paper`, `--paper-raised`)와 잉크(`--ink`)가 화면의 기본 질감을 만들고, 일차 노선 색상(`--d1`~`--d6`)은 경로·일차·활성 표시·포커스에만 제한적으로 사용한다.

**The Labelled Day-Line Rule.** 일차 색상(`--d1`~`--d6`)은 `PRODUCT.md`의 WCAG 2.2 AA 원칙에 따라 색만으로 구분하지 않고 반드시 `"D1"` 같은 텍스트 라벨과 함께 표기한다(`.day-chip`).

## Typography

**Display Font:** `Pretendard Variable`, `Pretendard` (폴백: `-apple-system`, `"Segoe UI"`, `"Apple SD Gothic Neo"`, `"Noto Sans KR"`, `sans-serif`) — `apps/web/src/main.tsx`에서 `pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css`를 직접 로드한다.
**Body Font:** 동일 (`Pretendard Variable` 단일 패밀리).
**Numeric Treatment:** `body` 기본값은 `font-feature-settings: "ss06", "tnum" 0`이며, 시각·거리·개수·날짜(`time`, `.tabular`, `[data-tabular]`, `.day-chip`, `.lab-sheet__meta`, `.community-post-card__meta`, `.community-post-card__stats`)에 `font-variant-numeric: tabular-nums`를 적용한다.

**Character:** 기하학적으로 정돈된 산세리프 가변 폰트 하나로 영문과 한글을 동시에 처리하며, 큰 제목의 타이트한 자간(`-0.03em`~`-0.035em`)과 굵은 웨이트(`700`–`800`)로 계층을 만든다.

### Hierarchy
- **Display** (`800`, `clamp(2.1rem, 4.8vw, 4.1rem)`, `line-height: 1.02`, `letter-spacing: -0.035em`, `text-wrap: balance`): 홈 풀블리드 밴 사진 히어로 제목(`.home-hero__content h1`, user decision 2026-12-06).
- **Headline** (`800`, `clamp(1.75rem, 2.6vw, 2.35rem)`, `line-height: 1.12`, `letter-spacing: -0.03em`): 서브 페이지 상단 제목(`.page-head h1`, `.page-header h1`).
- **Title** (`700`, `1.125rem` / `--text-heading`, `line-height: 1.3`, `letter-spacing: -0.02em`): 시트 섹션 제목(`.lab-sheet__head h2`), 커뮤니티 카드 제목(`.community-post-card__author h3`), 셸 워드마크(`.brand__wordmark`).
- **Body** (`400`, `0.96875rem` / `--text-body`, `body` 기본 `line-height: 1.5`): 페이지 설명문(`max-width: 62ch`~`68ch`), 카드 본문, 입력값.
- **Label** (`600`–`700`, `0.8125rem` / `--text-sm`, `line-height: 1.5`): `FlowLine` 정류장 라벨/힌트, 필터 항목, 메타 정보, 푸터 콜로폰.

### Named Rules
**The Tabular Figures Rule.** 시간(`09:00`), 거리(`3.5 km`), 일차 수, 좋아요/포크 수치는 세로 열이 흔들리지 않도록 반드시 `tabular-nums`를 적용한다.

**The No-Eyebrow Rule.** 제목 위에 장식용 대문자 키커(`.eyebrow`)를 두지 않는다(`apps/web/src/styles/global.css`의 `.eyebrow` 규칙에서 `display: none`으로 억제).

## Layout

콘텐츠 컨테이너(`.topbar__inner`, `.page-frame__content`, `.page-container`, `.site-colophon__inner`)는 기본 최대 폭 `1320px`에서 시작해 넓은 화면에서 단계적으로 확장된다. 좌우 패딩은 `clamp(16px, 3vw, 32px)`를 사용한다.

- **컨테이너 확장 브레이크포인트:** 기본 `min(100%, 1320px)` · `≥1680px`에서 `1560px` · `≥1920px`에서 `1720px`.
- **주요 반응형 브레이크포인트:**
  - `≤1180px`: 2열 페이지·플래너 레이아웃 단열 전환.
  - `≥1280px`: 커뮤니티 레이아웃(`.community-layout`)이 `minmax(0, 1fr) 300px`(우측 고정 레일 `top: 76px`) 2열로 전환.
  - `≥760px`: 커뮤니티 피드(`.community-post-feed`) 2열 그리드(`repeat(2, minmax(0, 1fr))`, `gap: 20px`).
  - `≤960px`: 장소 추출 워크벤치(`.lab-workbench`, 데스크톱 `1.55fr : 0.85fr`) 및 샘플 보드 섹션(`.home-sample__inner`, 데스크톱 `4fr : 7fr`) 단열 전환.
  - `≤840px`: 상단 셸 바가 2행 그리드로 재배치(1행 브랜드+언어/프로필, 2행 가로 스크롤 가능한 42px 네비게이션), `FlowLine` 힌트 텍스트 숨김.
  - `≤640px` / `≤600px`: 히어로 사진 높이 축소(`clamp(270px, 74vw, 360px)`), 워크벤치 입력 컨트롤 100% 폭 스택.
- **도트 그리드 패턴:** 작업 표면(`.home-sample`, `.lab-workbench-bar`, `.sample-board__map`, `.schematic-map`, `.empty-state`)에 `16px × 16px` 간격의 `1px` 잉크 점(`--dot-grid`)을 배경으로 깐다.

## Elevation & Depth

TripFlow는 **종이 톤 층위 + 1px 헤어라인 구분선**을 기본으로 하고, 잉크 색상이 섞인 얕은 그림자 두 단계만 제한적으로 사용하는 하이브리드 평면 체계다. `backdrop-filter` 유리 효과나 장식용 배경 블러는 노트북 레이어(`.app-shell__backdrop { display: none; }`)에서 배제한다.

### Shadow Vocabulary
- **Medium Sheet Shadow** (`--shadow-md`: `0 1px 0 rgba(28, 39, 51, 0.04), 0 6px 16px -10px rgba(28, 39, 51, 0.28)`): 기본 패널·카드 시트의 미세한 지면 분리. 커뮤니티 카드(`.community-post-card`)와 추출기 시트(`.lab-sheet`)는 `box-shadow: none`으로 완전히 평탄하게 둔다.
- **Large Board Shadow** (`--shadow-lg`: `0 2px 0 rgba(28, 39, 51, 0.05), 0 18px 40px -18px rgba(28, 39, 51, 0.38)`): 샘플 데이 보드(`.sample-board`) 등 단일 포컬 보드 강조에만 사용한다.

### Named Rules
**The Hairline-Over-Shadow Rule.** 구역 분리는 그림자보다 `1px solid var(--rule)` 경계선과 종이 톤 차이(`--paper` vs `--paper-raised`)로 먼저 해결한다.

## Shapes

모서리 반경은 세 단계 토큰(`--r-sm`, `--r-md`, `--r-lg`)과 원형/캡슐(`999px` / `50%`)로 제한한다.

- **Small (`4px`, `--r-sm`):** 전역 `:focus-visible` 외곽선 반경.
- **Medium (`8px`, `--r-md`):** 버튼, 텍스트 입력·셀렉트·텍스트영역, 언어 토글, 프로필 링크, 커뮤니티 갤러리 프레임, 피드백 배너, 썸네일.
- **Large (`12px`, `--r-lg`):** 시트(`.lab-sheet`, `.lab-aside`), 커뮤니티 카드·레일, 워크벤치 바, 샘플 보드, 빈 상태 박스.
- **Pill / Circle (`999px` / `50%`):** `.day-chip` 알약, `FlowLine` 정류장 원(`16px`), 추출 장소 번호 원(`24px`), `.day-dot`(`7px`), 슬라이드 원형 컨트롤(`38px`).
- **Dashed Border (`1px dashed var(--rule-strong)`):** 빈 상태(`.empty-state`), 예시 데이터 영역(`.lab-example`), 도식 지도 하단 주석(`.schematic-map__note`)에 사용해 "실제 저장 데이터 아님 / 보조 안내"임을 시각적으로 구분한다.

## Components

### Buttons
실용적이고 단단한 `8px` 모서리(`--r-md`)와 `40px` 최소 높이(`min-height: 40px`, `.button` 기본 `font-size: 0.92rem`, `font-weight: 700`; 히어로 CTA `.button--paper`는 `46px`, `font-size: var(--text-body)`)를 기본으로 한다.
- **Shape:** 완만한 모서리(`8px`, `--r-md`), 수평 패딩 `16px`(히어로 `.button--paper`는 `22px`).
- **Primary (`.button--primary`):** `--ink` 배경, `--ink-on` 텍스트, `1px solid var(--ink)` 테두리, `font-weight: 700`.
- **Hover / Active / Disabled:** 호버 시 `--shell-soft` 배경, 클릭 시 `translateY(1px)`, 비활성 시 `opacity: 0.5` + `cursor: not-allowed`.
- **Secondary / Ghost (`.button--secondary`, `.button--ghost`):** `--paper-raised` 배경, `--ink` 텍스트, `1px solid var(--rule-strong)` 테두리; 호버 시 테두리가 `--ink`로 짙어짐.
- **Paper (`.button--paper`):** 어두운 사진/셸 위 주 CTA. `--paper-bright` 배경 + `--ink` 텍스트; 호버 시 `--paper` 배경 + `--d1` 테두리.

### Chips
일차 노선 색과 텍스트를 묶어 보여주는 작은 캡슐이다.
- **Day Chip (`.day-chip`):** `999px` 반경, `padding: 2px 8px 2px 4px`, 앞쪽 `10px` 원형 노선 점(`--day`), `--day` 14% 혼합 배경과 40% 혼합 1px 테두리, `tabular-nums` 굵은 라벨(`0.78rem`, `800`).

### Cards / Containers
유리 효과 없이 종이 위에 얹힌 시트 형태를 취한다.
- **Corner Style:** `12px` (`--r-lg`).
- **Background:** `--paper-raised`(주 시트·카드), `--paper`(보조 사이드 `.lab-aside`).
- **Border & Shadow:** `1px solid var(--rule)` 기본; 커뮤니티 카드와 추출기 시트는 `box-shadow: none`, 레거시 패널류는 `--shadow-md`.
- **Internal Padding:** 커뮤니티 카드 `18px`, 추출기 시트 `20px 22px`, 레일 블록 `18px 20px`.

### Inputs / Fields
명확한 잉크 테두리와 버밀리온 포커스 피드백을 가진 입력 필드다.
- **Style:** `--paper-raised` 배경, `1px solid var(--rule-strong)` 테두리, `8px` 반경(`--r-md`), 콤팩트 셀렉트 `min-height: 46px`.
- **Focus:** 테두리가 `--ink`로 전환되고 `box-shadow: 0 0 0 3px color-mix(in srgb, var(--focus) 22%, transparent)` 링을 표시한다. `caret-color`는 `--focus`, 체크박스/라디오 `accent-color`는 `--ink`.

### Navigation
페이지 전체를 관통하는 청흑색 잉크 고정 바(`.topbar`)다.
- **Desktop (`>840px`):** `position: sticky; top: 0; z-index: 30`, 높이 `56px`, `--shell` 배경과 `1px solid var(--shell-soft)` 하단선. 좌측 워드마크(`.brand--wordmark` 앞 26×10px 2정류장-버밀리온 노선 마크), 중앙 4개 링크(활성 시 `box-shadow: inset 0 -3px 0 var(--d1)`), 우측 `EN / 한국어` 세그먼트 토글(`.lang-toggle`)과 프로필/로그인 링크(`.profile-link`).
- **Mobile (`≤840px`):** 2행 그리드로 접히며 네비게이션은 `42px` 높이의 가로 스크롤 행으로 유지된다.
- **Accessibility:** 최상단에 키보드 전용 `.skip-link`가 포함되어 `#main`으로 건너뛴다.

### FlowLine (Signature Component)
4단계 제품 여정(`Extract places → Arrange days → Check the route → Share`)을 하나의 수평 지하철 노선으로 표현한다(`apps/web/src/components/FlowLine.tsx`).
- **Geometry:** 4열 균등 그리드, 상단 `4px` 연결선(`--rule`, 완료 구간 `--d1`), 각 정류장 `16px` 원형 마커(`3px` 테두리). 현재 단계(`.is-current`)는 `--d1` 채움과 `4px` 반투명 링, `aria-current="step"`으로 표시한다.
- **Responsive:** `≤840px`에서는 정류장 라벨만 남기고 `.flow-line__hint`를 숨긴다.

### SampleDayBoard & SchematicRouteMap (Signature Components)
지도 키가 없거나 랜딩 샘플을 보여줄 때 도트 그리드 종이 위에 노선과 정류장을 직접 그리는 SVG 지도다(`SampleDayBoard.tsx`, `SchematicRouteMap.tsx`).
- **Map Surface:** `background: var(--dot-grid), var(--paper)`, `stroke-linecap: round`, `stroke-linejoin: round` 노선(`4px`–`6px`), 정류장 원형 마커와 번호, 종이 외곽선(`paint-order: stroke`)으로 가독성을 확보한 라벨, 우상단 나침반(`N`).
- **Motion:** `SampleDayBoard`의 노선은 `draw-line`(`1400ms cubic-bezier(0.16, 1, 0.3, 1)`)으로 그려지며, `prefers-reduced-motion: reduce`에서 모든 전환·애니메이션을 `0.01ms`로 비활성화한다.

### Browser Surfaces
기본 브라우저 스타일도 팔레트에 맞춰 통일한다(`apps/web/src/styles/global.css`의 `::selection`, `:focus-visible`, `*` 스크롤바, `a` 규칙).
- `::selection`: `--d5` 45% 혼합 배경 + `--ink` 텍스트.
- `:focus-visible`: `2px solid var(--focus)`, `outline-offset: 2px`, `border-radius: var(--r-sm)`.
- Scrollbars: `scrollbar-color: var(--rule-strong) transparent; scrollbar-width: thin;`.
- Links: `text-underline-offset: 3px`.

## Do's and Don'ts

### Do:
- **Do** 모든 신규 배경·텍스트·경계선에 `global.css` `:root`의 `--paper*`, `--ink*`, `--rule*`, `--d1`~`--d6` 토큰을 사용한다.
- **Do** 일차 색상을 표시할 때는 반드시 `"D1"` 같은 텍스트 라벨(`.day-chip`)을 함께 붙여 색각 이상 사용자도 일차를 구분할 수 있게 한다.
- **Do** 시간·거리·통계 수치에 `<time>` 또는 `.tabular`(`font-variant-numeric: tabular-nums`)을 적용한다.
- **Do** 키가 없거나 데이터가 비어 있는 상태에는 점선 경계(`1px dashed var(--rule-strong)`)와 도트 그리드(`.empty-state`, `.lab-example`, `.schematic-map__note`)로 다음 행동을 정직하게 안내한다.
- **Do** 모션을 추가할 때 `prefers-reduced-motion: reduce` 전역 규칙과 충돌하지 않게 유지한다.

### Don't:
- **Don't** 제목 위에 장식용 대문자 eyebrow/kicker 라벨을 올리지 않는다.
- **Don't** 카드 안에 다시 그림자·테두리가 있는 카드를 중첩하지 않는다(내부 구획은 `1px solid var(--rule)` 헤어라인으로 나눈다).
- **Don't** 둥근 박스나 필터 항목 한쪽 면에만 세로 강조 막대(`border-left: 3px solid ...`)를 붙이지 않는다.
- **Don't** `global.css`의 `--d1`~`--d6` 노선 색상을 무시하고 별도 Tailwind 기본 팔레트(`#2563eb`, `#f97316` 등)를 하드코딩하지 않는다.
- **Don't** 유리 효과(`backdrop-filter`), 배경 블러 오브, 0-오프셋 네온/색상 후광 그림자를 표면에 추가하지 않는다.

## Raster Provenance (Unsplash)

앱이 직접 번들하는 로컬 래스터 파일은 없으며, 화면에 사용하는 외부 사진은 모두 코드에 명시된 Unsplash CDN(`https://images.unsplash.com/photo-<id>`, Unsplash License) URL이다. 개별 촬영자 표기는 코드에 포함되어 있지 않으므로 추측해 적지 않고, 실제 코드에 등재된 photo ID와 사용 위치를 기준으로 출처를 관리한다.

| 사용 위치 | 코드 파일 | Unsplash Photo ID |
|---|---|---|
| 홈 히어로 (`.home-hero`) | `apps/web/src/pages/HomePage.tsx` | `photo-1469854523086-cc02fe5d8800` |
| 홈 샘플 슬라이드 (`sampleSlideSpecs`) | `apps/web/src/components/home/DestinationSlides.tsx` | `photo-1507525428034-b723cf961d3e`, `photo-1501785888041-af3ef285b470`, `photo-1499856871958-5b9627545d1a`, `photo-1509042239860-f550ce710b93`, `photo-1500530855697-b586d89ba3ee`, `photo-1500534314209-a25ddb2bd429` |
| 커뮤니티 카드 갤러리 (`imageSets.urban`) | `apps/web/src/components/cards/RouteMarketCard.tsx` | `photo-1499856871958-5b9627545d1a`, `photo-1500530855697-b586d89ba3ee`, `photo-1469854523086-cc02fe5d8800`, `photo-1480714378408-67cf0d13bc1b`, `photo-1486299267070-83823f5448dd` |
| 커뮤니티 카드 갤러리 (`imageSets.cafe`) | `apps/web/src/components/cards/RouteMarketCard.tsx` | `photo-1509042239860-f550ce710b93`, `photo-1495474472287-4d71bcdd2085`, `photo-1445116572660-236099ec97a0`, `photo-1453614512568-c4024d13c247`, `photo-1511920170033-f8396924c348` |
| 커뮤니티 카드 갤러리 (`imageSets.walking`) | `apps/web/src/components/cards/RouteMarketCard.tsx` | `photo-1500534314209-a25ddb2bd429`, `photo-1527631746610-bca00a040d60`, `photo-1476514525535-07fb3b4ae5f1`, `photo-1501785888041-af3ef285b470`, `photo-1500534623283-312aade485b7` |
| 커뮤니티 카드 갤러리 (`imageSets.coast`) | `apps/web/src/components/cards/RouteMarketCard.tsx` | `photo-1507525428034-b723cf961d3e`, `photo-1500375592092-40eb2168fd21`, `photo-1519046904884-53103b34b206`, `photo-1505142468610-359e7d316be0`, `photo-1506929562872-bb421503ef21`, `photo-1510414842594-a61c69b5ae57`, `photo-1471922694854-ff1b63b20054`, `photo-1473116763249-2faaef81ccda`, `photo-1520942702018-0862200e6873` |
| 커뮤니티 홋카이도 드라이브 (`scenicDriveImages`) | `apps/web/src/components/cards/RouteMarketCard.tsx` | `photo-1476514525535-07fb3b4ae5f1`, `photo-1501785888041-af3ef285b470`, `photo-1500534314209-a25ddb2bd429`, `photo-1500534623283-312aade485b7` |
| 스타일시트 테마 폴백 배경 | `apps/web/src/styles/global.css` | `photo-1499856871958-5b9627545d1a`, `photo-1509042239860-f550ce710b93`, `photo-1469854523086-cc02fe5d8800`, `photo-1507525428034-b723cf961d3e`, `photo-1500530855697-b586d89ba3ee`, `photo-1495474472287-4d71bcdd2085`, `photo-1500534314209-a25ddb2bd429`, `photo-1501785888041-af3ef285b470` |
| API 인기 코스 기본 썸네일 (`getCommunityThemeImage`) | `apps/api/src/modules/content/content.repository.js` | `photo-1509042239860-f550ce710b93`, `photo-1495474472287-4d71bcdd2085`, `photo-1500534314209-a25ddb2bd429`, `photo-1501785888041-af3ef285b470`, `photo-1507525428034-b723cf961d3e`, `photo-1500530855697-b586d89ba3ee`, `photo-1499856871958-5b9627545d1a` |
