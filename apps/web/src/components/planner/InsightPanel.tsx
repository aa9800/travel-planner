import { useT } from "@/i18n/LanguageProvider";
import { AlertTriangle, Clock3, Footprints } from "lucide-react";

type PlannerInsight = {
  iconKey: "footprints" | "clock";
  title: string;
  description: string;
};

type InsightPanelProps = {
  insights: PlannerInsight[];
};

function renderIcon(iconKey: PlannerInsight["iconKey"]) {
  if (iconKey === "clock") {
    return <Clock3 size={16} />;
  }

  return <Footprints size={16} />;
}

export function InsightPanel({ insights }: InsightPanelProps) {
  const t = useT();
  return (
    <section className="insight-panel">
      <div className="insight-panel__header">
        <div className="insight-panel__icon">
          <AlertTriangle size={24} />
        </div>
        <div>
          <p className="eyebrow">{t("planner.insight.eyebrow")}</p>
          <h2>{t("planner.insight.title")}</h2>
        </div>
      </div>

      <div className="insight-panel__list">
        {insights.length === 0 ? (
          <article className="insight-card">
            <div>
              <h3>{t("planner.insight.waiting")}</h3>
              <p>{t("planner.insight.waitingHint")}</p>
            </div>
          </article>
        ) : null}

        {insights.map((item) => (
          <article key={item.title} className="insight-card">
            <div className="insight-card__icon">{renderIcon(item.iconKey)}</div>
            <div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
