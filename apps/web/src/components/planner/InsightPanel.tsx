import { useLanguage, useT } from "@/i18n/LanguageProvider";
import type { MessageKey } from "@/i18n/ko";
import type { ReactNode } from "react";
import { Flag, MapPin, Route, Timer } from "lucide-react";
import { formatDuration } from "@/lib/duration";
import type { RouteBriefing } from "@/lib/routeBriefing";

type InsightPanelProps = {
  briefing: RouteBriefing;
  dayNumber: number;
};

type BriefingLine = {
  key: string;
  icon: ReactNode;
  message: MessageKey;
  params: Record<string, string | number>;
};

/** Fill a message template, wrapping each filled-in value in <strong> so the numbers stand out. */
function emphasize(template: string, params: Record<string, string | number>) {
  return template.split(/\{(\w+)\}/g).map((part, index) =>
    index % 2 === 1 && part in params ? <strong key={index}>{params[part]}</strong> : part,
  );
}

export function InsightPanel({ briefing, dayNumber }: InsightPanelProps) {
  const t = useT();
  const [lang] = useLanguage();
  const lines: BriefingLine[] = [];

  if (briefing.start) {
    lines.push({
      key: "start",
      icon: <Flag size={15} />,
      message: briefing.start.carriedOver ? "planner.briefing.carryOver" : "planner.briefing.start",
      params: { name: briefing.start.name },
    });
  }

  lines.push({
    key: "stops",
    icon: <MapPin size={15} />,
    message: "planner.briefing.stops",
    params: { count: briefing.stopCount },
  });

  if (briefing.travel) {
    lines.push({
      key: "travel",
      icon: <Route size={15} />,
      message: "planner.briefing.travel",
      params: {
        km: briefing.travel.distanceKm.toFixed(1),
        duration: formatDuration(briefing.travel.minutes, lang),
      },
    });
  }

  if (briefing.longestLeg) {
    lines.push({
      key: "longest",
      icon: <Timer size={15} />,
      message: "planner.briefing.longest",
      params: {
        label: briefing.longestLeg.label,
        km: briefing.longestLeg.distanceKm.toFixed(1),
        duration: formatDuration(briefing.longestLeg.minutes, lang),
      },
    });
  }

  return (
    <section className="insight-panel" aria-labelledby="route-briefing-title">
      <h3 id="route-briefing-title">{t("planner.insight.title", { day: dayNumber })}</h3>
      <ul className="insight-panel__list">
        {lines.map((line) => (
          <li key={line.key} className="insight-card">
            <span className="insight-card__icon" aria-hidden="true">{line.icon}</span>
            <p>{emphasize(t(line.message), line.params)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
