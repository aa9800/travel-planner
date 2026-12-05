import { Link } from "react-router-dom";

export type FlowStep = "video" | "days" | "route" | "share";

const order: FlowStep[] = ["video", "days", "route", "share"];

const targets: Record<FlowStep, string> = {
  video: "/place-extraction",
  days: "/setup",
  route: "/planner",
  share: "/community",
};

export type FlowLineLabels = Record<FlowStep, { label: string; hint: string }> & {
  navLabel: string;
};

type FlowLineProps = {
  labels: FlowLineLabels;
  current?: FlowStep;
  linked?: boolean;
  className?: string;
};

/** The four-step product flow drawn as one transit line. */
export function FlowLine({ labels, current, linked = true, className }: FlowLineProps) {
  const currentIndex = current ? order.indexOf(current) : -1;

  return (
    <nav aria-label={labels.navLabel} className={className}>
      <ol className="flow-line">
        {order.map((step, index) => {
          const state =
            index < currentIndex ? "is-done" : index === currentIndex ? "is-current" : "";
          const content = (
            <>
              <span className="flow-line__label">{labels[step].label}</span>
              <span className="flow-line__hint">{labels[step].hint}</span>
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
