import { translate } from "@/i18n/LanguageProvider";
import { apiFetch } from "./http";

// Open-Meteo reports km/h; 36 km/h is 10 m/s, a strong breeze.
const WINDY_KMH = 36;

export type TripWeather = {
  date: string;
  basisLabel: string;
  locationName: string;
  temperatureText: string;
  condition: string;
  precipitationText: string;
  windText: string;
  advice: string;
};

type WeatherRequest = {
  lat: number;
  lng: number;
  date: string;
  locationName: string;
};

type OpenMeteoResponse = {
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    weather_code?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    wind_speed_10m?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
  };
};

function getWeatherCondition(code?: number) {
  if (code === 0) return translate("weather.cond.clear");
  if (code === 1 || code === 2) return translate("weather.cond.mostlyClear");
  if (code === 3) return translate("weather.cond.cloudy");
  if (code === 45 || code === 48) return translate("weather.cond.fog");
  if ([51, 53, 55, 56, 57].includes(Number(code))) return translate("weather.cond.drizzle");
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(Number(code))) return translate("weather.cond.rain");
  if ([71, 73, 75, 77, 85, 86].includes(Number(code))) return translate("weather.cond.snow");
  if ([95, 96, 99].includes(Number(code))) return translate("weather.cond.thunder");
  return translate("weather.cond.unknown");
}

function buildWeatherAdvice(code?: number, precipitationProbability = 0, windSpeed = 0) {
  if ([95, 96, 99].includes(Number(code))) {
    return translate("weather.advice.thunder");
  }

  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(Number(code)) || precipitationProbability >= 50) {
    return translate("weather.advice.rain");
  }

  if ([71, 73, 75, 77, 85, 86].includes(Number(code))) {
    return translate("weather.advice.snow");
  }

  if (windSpeed >= WINDY_KMH) {
    return translate("weather.advice.wind");
  }

  return translate("weather.advice.fine");
}

function formatTemperature(current?: number, min?: number, max?: number) {
  if (typeof current === "number") {
    return `${Math.round(current)}°C`;
  }

  if (typeof min === "number" && typeof max === "number") {
    return `${Math.round(min)}° / ${Math.round(max)}°C`;
  }

  return "-";
}

function getDaytimeIndexes(times: string[] = [], date: string) {
  const indexes = times
    .map((time, index) => ({ time, index }))
    .filter(({ time }) => {
      if (!time.startsWith(`${date}T`)) {
        return false;
      }

      const hour = Number(time.slice(11, 13));
      return hour >= 9 && hour <= 21;
    })
    .map(({ index }) => index);

  if (indexes.length > 0) {
    return indexes;
  }

  return times
    .map((time, index) => ({ time, index }))
    .filter(({ time }) => time.startsWith(`${date}T`))
    .map(({ index }) => index);
}

function average(values: Array<number | undefined>) {
  const validValues = values.filter((value): value is number => typeof value === "number");

  if (validValues.length === 0) {
    return undefined;
  }

  return validValues.reduce((sum, value) => sum + value, 0) / validValues.length;
}

function pickRepresentativeWeatherCode(codes: Array<number | undefined>) {
  const validCodes = codes.filter((code): code is number => typeof code === "number");

  if (validCodes.length === 0) {
    return undefined;
  }

  const rainyCode = validCodes.find((code) =>
    [61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code),
  );

  if (rainyCode) {
    return rainyCode;
  }

  const counts = new Map<number, number>();
  validCodes.forEach((code) => {
    counts.set(code, (counts.get(code) ?? 0) + 1);
  });

  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0];
}

const FORECAST_MAX_DAYS_AHEAD = 15;

export function isWeatherDateInForecastRange(date: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  const parsed = new Date(targetUtc);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }

  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);
  return diffDays >= 0 && diffDays <= FORECAST_MAX_DAYS_AHEAD;
}

export async function fetchTripWeather({
  lat,
  lng,
  date,
  locationName,
}: WeatherRequest): Promise<TripWeather> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    timezone: "auto",
    hourly: "temperature_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    start_date: date,
    end_date: date,
  });

  const response = await apiFetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);

  if (!response.ok) {
    throw new Error(translate("weather.fetchError"));
  }

  const data = (await response.json()) as OpenMeteoResponse;
  const daytimeIndexes = getDaytimeIndexes(data.hourly?.time, date);
  const dayIndex = Math.max(0, data.daily?.time?.findIndex((item) => item === date) ?? 0);
  const representativeCode = pickRepresentativeWeatherCode(
    daytimeIndexes.map((index) => data.hourly?.weather_code?.[index]),
  );
  const dailyCode = data.daily?.weather_code?.[dayIndex];
  const weatherCode = typeof representativeCode === "number" ? representativeCode : dailyCode;
  const precipitationProbability =
    average(daytimeIndexes.map((index) => data.hourly?.precipitation_probability?.[index])) ??
    data.daily?.precipitation_probability_max?.[dayIndex] ??
    0;
  const precipitation =
    average(daytimeIndexes.map((index) => data.hourly?.precipitation?.[index])) ?? 0;
  const windSpeed =
    average(daytimeIndexes.map((index) => data.hourly?.wind_speed_10m?.[index])) ?? 0;
  const temperature =
    average(daytimeIndexes.map((index) => data.hourly?.temperature_2m?.[index]));

  return {
    date,
    basisLabel: translate("weather.basis"),
    locationName,
    temperatureText: formatTemperature(
      temperature,
      data.daily?.temperature_2m_min?.[dayIndex],
      data.daily?.temperature_2m_max?.[dayIndex],
    ),
    condition: getWeatherCondition(weatherCode),
    precipitationText:
      precipitationProbability > 0
        ? translate("weather.rainChance", { percent: Math.round(precipitationProbability) })
        : precipitation > 0
          ? translate("weather.rainAmount", { mm: precipitation.toFixed(1) })
          : translate("weather.rainLow"),
    windText: windSpeed > 0 ? translate("weather.wind", { speed: Math.round(windSpeed) }) : translate("weather.windNone"),
    advice: buildWeatherAdvice(weatherCode, precipitationProbability, windSpeed),
  };
}
