import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Heart, MapPin, Pause, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { useLocale, useT } from "@/i18n/LanguageProvider";
import type { PopularDestination } from "@/lib/contentApi";
import { DAY_LINE_VARS } from "@/lib/dayAccent";

type Lang = "en" | "ko";

export type Slide = {
  id: string;
  title: string;
  place: string;
  imageUrl: string;
  href?: string;
  likes?: number;
  days?: number;
};

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&q=72`;

// Shown only when the API has no shared routes to offer. Labelled "Sample" in the UI.
const sampleSlides: Record<Lang, Slide[]> = {
  en: [
    { id: "s-coast", title: "Sunset walk along the coast", place: "Coast", imageUrl: photo("1507525428034-b723cf961d3e"), days: 2 },
    { id: "s-lake", title: "A slow morning on the lake", place: "Lakes & mountains", imageUrl: photo("1501785888041-af3ef285b470"), days: 2 },
    { id: "s-city", title: "Bridges after dark", place: "Paris", imageUrl: photo("1499856871958-5b9627545d1a"), days: 3 },
    { id: "s-cafe", title: "Three cafés in one afternoon", place: "Café hopping", imageUrl: photo("1509042239860-f550ce710b93"), days: 1 },
    { id: "s-road", title: "Long road, short stops", place: "Road trip", imageUrl: photo("1500530855697-b586d89ba3ee"), days: 3 },
    { id: "s-ridge", title: "Up early for the ridgelines", place: "Mountains", imageUrl: photo("1500534314209-a25ddb2bd429"), days: 2 },
  ],
  ko: [
    { id: "s-coast", title: "해 질 녘 해안 산책", place: "바닷가", imageUrl: photo("1507525428034-b723cf961d3e"), days: 2 },
    { id: "s-lake", title: "호숫가에서 느린 아침", place: "호수와 산", imageUrl: photo("1501785888041-af3ef285b470"), days: 2 },
    { id: "s-city", title: "밤에 걷는 다리들", place: "파리", imageUrl: photo("1499856871958-5b9627545d1a"), days: 3 },
    { id: "s-cafe", title: "오후 한나절 카페 세 곳", place: "카페 투어", imageUrl: photo("1509042239860-f550ce710b93"), days: 1 },
    { id: "s-road", title: "긴 도로, 짧은 정차", place: "로드트립", imageUrl: photo("1500530855697-b586d89ba3ee"), days: 3 },
    { id: "s-ridge", title: "능선을 보러 이른 출발", place: "산", imageUrl: photo("1500534314209-a25ddb2bd429"), days: 2 },
  ],
};

export function routesToSlides(routes: PopularDestination[]): Slide[] {
  return routes
    .filter((route) => route.imageUrl)
    .map((route) => ({
      id: route.id,
      title: route.title,
      place: route.destination,
      imageUrl: route.imageUrl,
      href: `/community/${route.id}`,
      likes: route.likes,
      days: route.days,
    }));
}

const ADVANCE_MS = 5200;

function prefersReducedMotion() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

type DestinationSlidesProps = {
  lang: Lang;
  slides: Slide[] | null;
};

export function DestinationSlides({ lang, slides }: DestinationSlidesProps) {
  const t = useT();
  const locale = useLocale();
  const isSample = !slides || slides.length === 0;
  const items = isSample ? sampleSlides[lang] : slides;
  const [active, setActive] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(prefersReducedMotion);
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setActive(0);
  }, [items]);

  const go = useCallback(
    (next: number) => setActive((next + items.length) % items.length),
    [items.length],
  );

  // The list can shrink between renders; never render an index past its end.
  const shown = active < items.length ? active : 0;
  const hasMany = items.length > 1;
  const isRunning = isPlaying && !isHovered && !isFocused && !reduceMotion && hasMany;

  useEffect(() => {
    if (!isRunning) return undefined;
    const timer = window.setTimeout(() => go(shown + 1), ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [shown, go, isRunning]);

  const current = items[shown];
  if (!current) return null;

  return (
    <section
      ref={rootRef}
      className={`slides${isRunning ? " is-running" : ""}`}
      aria-roledescription="carousel"
      aria-label={isSample ? t("home.slidesSampleLabel") : t("home.slidesLabel")}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setIsFocused(false);
      }}
    >
      <div className="slides__stage">
        {items.map((slide, index) => (
          <img
            key={slide.id}
            className={`slides__photo${index === shown ? " is-active" : ""}`}
            src={slide.imageUrl}
            alt=""
            loading={index === 0 ? "eager" : "lazy"}
            aria-hidden="true"
          />
        ))}

        <div
          className="slides__tag"
          role="group"
          aria-roledescription="slide"
          aria-label={t("home.slideOf", { index: shown + 1, total: items.length })}
          aria-live={isRunning ? "off" : "polite"}
          aria-atomic="true"
        >
          <span className="slides__count">
            {String(shown + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
            {isSample ? <span className="slides__sample">{t("home.sample")}</span> : null}
          </span>
          <strong className="slides__title">
            {current.href ? <Link to={current.href}>{current.title}</Link> : current.title}
          </strong>
          <span className="slides__meta">
            <span>
              <MapPin size={13} aria-hidden="true" />
              {current.place}
            </span>
            {typeof current.likes === "number" ? (
              <span>
                <Heart size={13} aria-hidden="true" />
                {t("home.likes", { count: current.likes.toLocaleString(locale) })}
              </span>
            ) : null}
          </span>
        </div>

        {hasMany ? (
        <div className="slides__controls">
          <button type="button" onClick={() => go(shown - 1)} aria-label={t("home.slidePrev")}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          {!reduceMotion ? (
            <button
              type="button"
              onClick={() => setIsPlaying((value) => !value)}
              aria-label={isPlaying ? t("home.slidePause") : t("home.slidePlay")}
            >
              {isPlaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            </button>
          ) : null}
          <button type="button" onClick={() => go(shown + 1)} aria-label={t("home.slideNext")}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
        ) : null}
      </div>

      <ol className="slides__index">
        {items.map((slide, index) => (
          <li key={slide.id}>
            <button
              type="button"
              className={index === shown ? "is-active" : undefined}
              aria-current={index === shown ? "true" : undefined}
              onClick={() => go(index)}
            >
              <span className="slides__num">{String(index + 1).padStart(2, "0")}</span>
              <span className="slides__label">
                <span>{slide.title}</span>
                <small>{slide.place}</small>
              </span>
              {typeof slide.days === "number" && slide.days > 0 ? (
                <span className="slides__days" aria-label={t("home.slideDays", { count: slide.days })}>
                  {Array.from({ length: Math.min(slide.days, 6) }, (_, dotIndex) => (
                    <span
                      key={dotIndex}
                      className="day-dot"
                      style={{ backgroundColor: DAY_LINE_VARS[dotIndex % DAY_LINE_VARS.length] }}
                      aria-hidden="true"
                    />
                  ))}
                </span>
              ) : null}
              {index === shown ? (
                <span
                  key={`${slide.id}-${shown}`}
                  className="slides__progress"
                  style={{ animationDuration: `${ADVANCE_MS}ms` }}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
