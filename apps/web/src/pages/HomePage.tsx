import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { FlowLine } from "@/components/FlowLine";
import { DestinationSlides, routesToSlides } from "@/components/home/DestinationSlides";
import { SampleDayBoard } from "@/components/home/SampleDayBoard";
import { useLanguage, useT } from "@/i18n/LanguageProvider";
import { fetchHomeContent, type PopularDestination } from "@/lib/contentApi";

type ShelfState =
  | { status: "loading" }
  | { status: "ready"; routes: PopularDestination[] }
  | { status: "error" };

const heroPhoto =
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1400&q=75";

export function HomePage() {
  const t = useT();
  const [lang] = useLanguage();
  const [shelf, setShelf] = useState<ShelfState>({ status: "loading" });

  useEffect(() => {
    let isMounted = true;

    fetchHomeContent()
      .then((data) => {
        if (isMounted) {
          setShelf({ status: "ready", routes: data.popularDestinations.slice(0, 6) });
        }
      })
      .catch(() => {
        if (isMounted) {
          setShelf({ status: "error" });
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const slides = useMemo(
    () => (shelf.status === "ready" ? routesToSlides(shelf.routes) : null),
    [shelf],
  );

  return (
    <div className="home">
      <section className="home-desk">
        <div className="home-desk__copy">
          <h1>{t("home.title")}</h1>
          <p className="home-desk__lede">{t("home.lede")}</p>

          <div className="home-desk__actions">
            <Link to="/place-extraction" className="button button--primary">
              {t("home.ctaVideo")}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/setup" className="button button--secondary">
              {t("home.ctaPlan")}
            </Link>
          </div>

          <div className="ticket home-desk__flow">
            <span className="ticket__stub" aria-hidden="true">
              {t("home.ticketStub")}
            </span>
            <FlowLine />
          </div>
        </div>

        <figure className="postcard">
          <div className="postcard__photo">
            <img src={heroPhoto} alt={t("home.heroAlt")} fetchPriority="high" />
          </div>
          <figcaption className="postcard__caption">
            <span>{t("home.heroCaption")}</span>
            <span className="postcard__no">No. 01</span>
          </figcaption>
          <span className="postcard__stamp" aria-hidden="true">
            <span>TRIP</span>
            <strong>FLOW</strong>
          </span>
          <svg className="postcard__postmark" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="44" />
            <circle cx="60" cy="60" r="36" />
            <text x="60" y="56">
              ON THE
            </text>
            <text x="60" y="72">
              ROAD
            </text>
          </svg>
        </figure>
      </section>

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

      <section className="home-sample" aria-labelledby="home-sample-title">
        <div className="home-sample__copy">
          <h2 id="home-sample-title">{t("home.sampleTitle")}</h2>
          <p>{t("home.sampleLede")}</p>
        </div>
        <SampleDayBoard lang={lang} />
      </section>
    </div>
  );
}
