import { useT, useLocale } from "@/i18n/LanguageProvider";
import { CloudSun, MapPin, Umbrella, Wind } from "lucide-react";
import type { TripWeather } from "@/lib/weatherApi";

type WeatherPanelProps = {
  weather: TripWeather | null;
  loading: boolean;
  error?: string;
  outOfRange?: boolean;
  locationName?: string;
};

function formatWeatherDate(dateValue: string | undefined, locale: string) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(`${dateValue}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }

  return date.toLocaleDateString(locale, { month: "long", day: "numeric" });
}

export function WeatherPanel({ weather, loading, error, outOfRange, locationName }: WeatherPanelProps) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className="weather-panel">
      <div className="weather-panel__header">
        <div className="weather-panel__icon">
          <CloudSun size={24} />
        </div>
        <div>
          <p className="eyebrow">{t("weather.eyebrow")}</p>
          <h2>{t("weather.title")}</h2>
        </div>
      </div>

      {loading ? (
        <article className="weather-card">
          <p>{t("weather.loading")}</p>
        </article>
      ) : null}

      {!loading && error ? (
        <article className="weather-card">
          <strong>{t("weather.error")}</strong>
          <p>{error}</p>
        </article>
      ) : null}

      {!loading && !error && outOfRange ? (
        <article className="weather-card">
          <strong>{t("weather.outOfRangeTitle")}</strong>
          <p>{t("weather.outOfRange")}</p>
        </article>
      ) : null}

      {!loading && !error && !outOfRange && !weather ? (
        <article className="weather-card">
          <strong>{t("weather.noPlace")}</strong>
          <p>{locationName ? t("weather.needCoords", { name: locationName }) : t("weather.addPlace")}</p>
        </article>
      ) : null}

      {!loading && !error && weather ? (
        <div className="weather-panel__body">
          <div className="weather-panel__place-line">
            <MapPin size={15} />
            <span>{t("weather.near", { name: weather.locationName })}</span>
            <b>{formatWeatherDate(weather.date, locale)}</b>
          </div>

          <div className="weather-panel__forecast">
            <strong>{weather.temperatureText}</strong>
            <span>{weather.condition}</span>
          </div>

          <p className="weather-panel__time">{weather.basisLabel}</p>

          <div className="weather-panel__chips">
            <span>
              <Umbrella size={15} />
              {weather.precipitationText}
            </span>
            <span>
              <Wind size={15} />
              {weather.windText}
            </span>
          </div>

          <p className="weather-panel__advice">{weather.advice}</p>
        </div>
      ) : null}
    </section>
  );
}
