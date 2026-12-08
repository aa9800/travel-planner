import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { FlowLine } from "@/components/FlowLine";
import { DestinationSlides, routesToSlides } from "@/components/home/DestinationSlides";
import { SampleDayBoard } from "@/components/home/SampleDayBoard";
import { useLanguage, useT } from "@/i18n/LanguageProvider";
import { fetchCommunityRoutes, fetchHomeContent, type PopularDestination } from "@/lib/contentApi";

type ShelfState =
  | { status: "loading" }
  | { status: "ready"; routes: PopularDestination[] }
  | { status: "error" };

const heroPhoto =
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=2000&q=80";

export function HomePage() {
  const t = useT();
  const [lang] = useLanguage();
  const [shelf, setShelf] = useState<ShelfState>({ status: "loading" });

  useEffect(() => {
    let isMounted = true;

    Promise.allSettled([fetchHomeContent(), fetchCommunityRoutes()])
      .then(([homeResult, communityResult]) => {
        if (!isMounted) return;

        if (homeResult.status !== "fulfilled") {
          setShelf({ status: "error" });
          return;
        }

        const daysById = new Map<string, number>();
        if (communityResult.status === "fulfilled") {
          for (const item of communityResult.value.routes) {
            if (typeof item.days === "number" && item.days > 0) {
              daysById.set(item.id, item.days);
            }
          }
        }

        setShelf({
          status: "ready",
          routes: homeResult.value.popularDestinations.slice(0, 6).map((route) => ({
            ...route,
            days: route.days ?? daysById.get(route.id),
          })),
        });
      });

    return () => {
      isMounted = false;
    };
  }, [lang]);

  const slides = useMemo(
    () => (shelf.status === "ready" ? routesToSlides(shelf.routes) : null),
    [shelf],
  );

  return (
    <div className="home">
      <section className="home-hero">
        <img className="home-hero__photo" src={heroPhoto} alt={t("home.heroAlt")} fetchPriority="high" />
        <div className="home-hero__scrim" aria-hidden="true" />
        <div className="page-container home-hero__content">
          <h1>{t("home.title")}</h1>
          <div className="home-hero__row">
            <p className="home-hero__lede">{t("home.lede")}</p>
            <div className="home-hero__actions">
              <Link to="/place-extraction" className="button button--paper">
                {t("home.ctaVideo")}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/setup" className="home-hero__link">
                {t("home.ctaPlan")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="home-flow-band">
        <div className="page-container">
          <FlowLine className="home-flow" />
        </div>
      </div>

      <div className="page-container">
        <section className="home-shelf" aria-labelledby="home-shelf-title">
          <div className="home-shelf__head">
            <h2 id="home-shelf-title">{t("home.shelfTitle")}</h2>
            <Link to="/community">{t("home.shelfAll")}</Link>
          </div>

          {shelf.status === "error" ? (
            <p className="home-shelf__note" role="status">
              {t("home.shelfError")}
            </p>
          ) : null}

          {shelf.status === "ready" && shelf.routes.length === 0 ? (
            <p className="home-shelf__note">{t("home.shelfEmpty")}</p>
          ) : null}

          {shelf.status === "loading" ? (
            <>
              <p className="home-shelf__note" role="status">
                {t("common.loading")}
              </p>
              <div className="slides slides--loading" aria-hidden="true" />
            </>
          ) : (
            <DestinationSlides lang={lang} slides={slides} />
          )}
        </section>
      </div>

      <section className="home-sample" aria-labelledby="home-sample-title">
        <div className="page-container home-sample__inner">
          <div className="home-sample__copy">
            <h2 id="home-sample-title">{t("home.sampleTitle")}</h2>
            <p>{t("home.sampleLede")}</p>
          </div>
          <SampleDayBoard lang={lang} />
        </div>
      </section>
    </div>
  );
}
