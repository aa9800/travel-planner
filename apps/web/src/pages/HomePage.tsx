import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Heart, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { translate, useLocale, useT } from "@/i18n/LanguageProvider";
import { fetchHomeContent, type PopularDestination } from "@/lib/contentApi";

function buildFallbackDestinations(): PopularDestination[] {
  return [
  {
    id: "fallback-1",
    title: translate("home.fallback.title"),
    description: translate("home.fallback.description"),
    destination: translate("home.fallback.destination"),
    author: "TripFlow",
    likes: 0,
    theme: "urban",
    imageUrl:
      "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=80&w=900",
  },
  ];
}

const heroBackgroundImage =
  "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=2000";

export function HomePage() {
  const t = useT();
  const locale = useLocale();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [loadedDestinations, setLoadedDestinations] = useState<PopularDestination[] | null>(null);
  const fallbackDestinations = useMemo(() => buildFallbackDestinations(), [t]);
  const popularDestinations = loadedDestinations ?? fallbackDestinations;

  useEffect(() => {
    let isMounted = true;

    async function loadHome() {
      try {
        const data = await fetchHomeContent();

        if (isMounted && data.popularDestinations.length > 0) {
          setLoadedDestinations(data.popularDestinations);
          setCurrentSlide(0);
        }
      } catch {
        if (isMounted) {
          setLoadedDestinations(null);
        }
      }
    }

    void loadHome();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentSlide((previous) => (previous + 1) % popularDestinations.length);
    }, 4000);

    return () => {
      window.clearInterval(timer);
    };
  }, [popularDestinations.length]);

  return (
    <div className="home-minimal">
      <section
        className="home-minimal__hero"
        style={{ backgroundImage: `url(${heroBackgroundImage})` }}
      >
        <div className="home-minimal__overlay" />

        <div className="home-minimal__content">
          <div className="home-minimal__copy">
            <p className="home-minimal__eyebrow">{t("home.eyebrow")}</p>
            <h1>
              {t("home.titleLine1")}
              <br />
              {t("home.titleLine2")}
            </h1>

            <Link to="/setup" className="home-minimal__cta">
              {t("home.cta")}
              <ChevronRight size={18} />
            </Link>
          </div>

          <div className="home-minimal__showcase">
            <div className="home-minimal__glow" />

            <div className="home-minimal__card">
              <div className="home-minimal__badge">
                <span className="home-minimal__pulse" />
                {t("home.badge")}
              </div>

              {popularDestinations.map((destination, index) => (
                <Link
                  key={destination.id}
                  to={`/community/${destination.id}`}
                  className={
                    index === currentSlide
                      ? "home-minimal__slide is-active"
                      : "home-minimal__slide"
                  }
                >
                  <img src={destination.imageUrl} alt={destination.destination} />

                  <div className="home-minimal__info">
                    <div className="home-minimal__meta">
                      <span>
                        <MapPin size={14} />
                        {destination.destination}
                      </span>
                      <strong>
                        <Heart size={14} />
                        {destination.likes.toLocaleString(locale)}
                      </strong>
                    </div>

                    <h2>{destination.destination}</h2>
                    <p>{destination.title}</p>
                  </div>
                </Link>
              ))}

              <div className="home-minimal__pagination">
                {popularDestinations.map((destination, index) => (
                  <button
                    key={destination.id}
                    type="button"
                    className={
                      index === currentSlide
                        ? "home-minimal__dot is-active"
                        : "home-minimal__dot"
                    }
                    onClick={() => setCurrentSlide(index)}
                    aria-label={t("home.viewDestination", { destination: destination.destination })}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
