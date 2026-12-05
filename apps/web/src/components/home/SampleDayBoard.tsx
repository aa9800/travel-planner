import { useState } from "react";

type Lang = "en" | "ko";

type SampleStop = {
  time: string;
  name: { en: string; ko: string };
  x: number;
  y: number;
  fromVideo?: boolean;
};

type SampleDay = {
  day: number;
  color: string;
  stops: SampleStop[];
};

// Illustrative sample trip for the landing page. Not user data.
const sampleDays: SampleDay[] = [
  {
    day: 1,
    color: "var(--d1)",
    stops: [
      { time: "10:20", name: { en: "Jeju Airport", ko: "제주국제공항" }, x: 262, y: 66 },
      { time: "11:40", name: { en: "Hamdeok Beach", ko: "함덕해수욕장" }, x: 372, y: 74, fromVideo: true },
      { time: "14:10", name: { en: "Seongsan Ilchulbong", ko: "성산일출봉" }, x: 548, y: 128, fromVideo: true },
      { time: "16:30", name: { en: "Seopjikoji", ko: "섭지코지" }, x: 532, y: 166, fromVideo: true },
    ],
  },
  {
    day: 2,
    color: "var(--d2)",
    stops: [
      { time: "09:30", name: { en: "Dongmun Market", ko: "동문재래시장" }, x: 286, y: 82 },
      { time: "11:50", name: { en: "Hyeopjae Beach", ko: "협재해수욕장" }, x: 92, y: 118, fromVideo: true },
      { time: "14:00", name: { en: "Osulloc Tea Museum", ko: "오설록 티뮤지엄" }, x: 168, y: 214, fromVideo: true },
      { time: "16:40", name: { en: "Sanbangsan", ko: "산방산" }, x: 214, y: 236 },
    ],
  },
];

const copy = {
  en: {
    title: "Sample trip · Jeju, 2 days",
    fromVideo: "from the video",
    day: (n: number) => `Day ${n}`,
    mapLabel: "Map of a sample two-day Jeju trip with one route line per day",
    sample: "Sample data",
  },
  ko: {
    title: "견본 일정 · 제주 2일",
    fromVideo: "영상에서 추출",
    day: (n: number) => `${n}일차`,
    mapLabel: "날짜별 노선으로 그린 제주 2일 견본 일정 지도",
    sample: "견본 데이터",
  },
} as const;

function linePath(stops: SampleStop[]) {
  return stops.map((stop, index) => `${index === 0 ? "M" : "L"}${stop.x} ${stop.y}`).join(" ");
}

export function SampleDayBoard({ lang = "en" }: { lang?: Lang }) {
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const t = copy[lang];

  return (
    <figure className="sample-board" aria-label={t.title}>
      <figcaption className="sample-board__caption">
        <span>{t.title}</span>
        <span className="sample-board__tag">{t.sample}</span>
      </figcaption>

      <div className="sample-board__body">
        <svg
          className="sample-board__map"
          viewBox="0 0 620 290"
          role="img"
          aria-label={t.mapLabel}
        >
          <path
            className="sample-board__island"
            d="M58 132 C70 88 150 58 236 50 C318 42 420 46 500 78 C560 102 590 140 572 182 C552 228 470 254 372 262 C276 270 172 262 108 232 C62 210 48 172 58 132 Z"
          />
          <path className="sample-board__peak" d="M300 150 l14 -22 l14 22 z" />

          {sampleDays.map((day) => {
            const dimmed = activeDay !== null && activeDay !== day.day;
            return (
              <g
                key={day.day}
                className={dimmed ? "sample-board__day is-dimmed" : "sample-board__day"}
                style={{ ["--line" as string]: day.color }}
              >
                <path className="sample-board__line" d={linePath(day.stops)} pathLength={1} />
                {day.stops.map((stop) => (
                  <circle
                    key={stop.name.en}
                    className="sample-board__station"
                    cx={stop.x}
                    cy={stop.y}
                    r={7}
                  />
                ))}
              </g>
            );
          })}
        </svg>

        <ol className="sample-board__days">
          {sampleDays.map((day) => (
            <li
              key={day.day}
              className="sample-board__daycol"
              style={{ ["--day" as string]: day.color }}
              onMouseEnter={() => setActiveDay(day.day)}
              onMouseLeave={() => setActiveDay(null)}
              onFocus={() => setActiveDay(day.day)}
              onBlur={() => setActiveDay(null)}
              tabIndex={0}
            >
              <span className="day-chip" style={{ ["--day" as string]: day.color }}>
                {t.day(day.day)}
              </span>
              <ol className="sample-board__stops">
                {day.stops.map((stop) => (
                  <li key={stop.name.en} className="sample-board__stop">
                    <time className="sample-board__time">{stop.time}</time>
                    <span className="sample-board__name">{stop.name[lang]}</span>
                    {stop.fromVideo ? (
                      <span className="sample-board__source">{t.fromVideo}</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
