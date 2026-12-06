import { useEffect, useState } from "react";
import { ArrowRight, Heart, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { FlowLine } from "@/components/FlowLine";
import { SampleDayBoard } from "@/components/home/SampleDayBoard";
import { useLanguage, useLocale, useT } from "@/i18n/LanguageProvider";
import { fetchHomeContent, type PopularDestination } from "@/lib/contentApi";

type ShelfState =
  | { status: "loading" }
  | { status: "ready"; routes: PopularDestination[] }
  | { status: "error" };

export function HomePage() {
  const t = useT();
  const locale = useLocale();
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

          <FlowLine className="home-desk__flow" />
        </div>

        <SampleDayBoard lang={lang} />
      </section>

      <section className="home-shelf" aria-labelledby="home-shelf-title">
        <div className="home-shelf__head">
          <h2 id="home-shelf-title">{t("home.shelfTitle")}</h2>
          <Link to="/community">{t("home.shelfAll")}</Link>
        </div>

        {shelf.status === "loading" ? (
          <p className="home-shelf__note" aria-live="polite">
            {t("common.loading")}
          </p>
        ) : null}

        {shelf.status === "error" ? (
          <p className="empty-state home-shelf__note" role="status">
            {t("home.shelfError")}
          </p>
        ) : null}

        {shelf.status === "ready" && shelf.routes.length === 0 ? (
          <p className="empty-state home-shelf__note">{t("home.shelfEmpty")}</p>
        ) : null}

        {shelf.status === "ready" && shelf.routes.length > 0 ? (
          <ul className="home-shelf__list">
            {shelf.routes.map((route) => (
              <li key={route.id} className="home-shelf__item">
                <Link to={`/community/${route.id}`}>
                  <img src={route.imageUrl} alt="" loading="lazy" />
                  <span>
                    <strong>{route.title}</strong>
                    <span className="home-shelf__meta">
                      <span>
                        <MapPin size={13} aria-hidden="true" />
                        {route.destination}
                      </span>
                      <span>
                        <Heart size={13} aria-hidden="true" />
                        {t("home.likes", { count: route.likes.toLocaleString(locale) })}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
