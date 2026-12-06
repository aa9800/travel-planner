import { Link } from "react-router-dom";
import { useT } from "@/i18n/LanguageProvider";

export type FlowStep = "video" | "days" | "route" | "share";

const order: FlowStep[] = ["video", "days", "route", "share"];

const targets: Record<FlowStep, string> = {
  video: "/place-extraction",
  days: "/setup",
  route: "/planner",
  share: "/community",
};

type FlowLineProps = {
  current?: FlowStep;
  linked?: boolean;
  className?: string;
};

/** The four-step product flow drawn as one transit line. */
export function FlowLine({ current, linked = true, className }: FlowLineProps) {
  const t = useT();
  const currentIndex = current ? order.indexOf(current) : -1;

  return (
    <nav aria-label={t("flow.nav")} className={className}>
      <ol className="flow-line">
        {order.map((step, index) => {
          const state =
            index < currentIndex ? "is-done" : index === currentIndex ? "is-current" : "";
          const content = (
            <>
              <span className="flow-line__label">{t(`flow.${step}.label` as const)}</span>
              <span className="flow-line__hint">{t(`flow.${step}.hint` as const)}</span>
            </>
          );

          return (
            <li
              key={step}
              className={`flow-line__stop ${state}`.trim()}
              aria-current={index === currentIndex ? "step" : undefined}
            >
              {linked ? <Link to={targets[step]}>{content}</Link> : content}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
