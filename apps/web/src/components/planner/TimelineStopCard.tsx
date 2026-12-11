import { useLanguage, useT } from "@/i18n/LanguageProvider";
import type { CSSProperties, ReactNode } from "react";
import { Clock3, Navigation, PencilLine, Trash2 } from "lucide-react";
import type { PlannerStop } from "@travel/shared";
import type { DayAccent } from "@/lib/dayAccent";
import { formatDuration } from "@/lib/duration";
import type { TimelineFreeTime } from "@/lib/plannerTimeline";

type TimelineStopCardProps = {
  stop: PlannerStop;
  index: number | string;
  last: boolean;
  moveModeLabel?: string | null;
  moveMinutes: number | null;
  freeTime?: TimelineFreeTime | null;
  parkingHint?: string | null;
  dayLocked?: boolean;
  unscheduled?: boolean;
  children?: ReactNode;
  accent?: DayAccent | null;
  onEdit?: (stop: PlannerStop) => void;
  onDelete?: (stop: PlannerStop) => void;
  onOpenDetail?: (stop: PlannerStop) => void;
  editing?: boolean;
  draggable?: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  onDragStart?: (stop: PlannerStop) => void;
  onDragOver?: (stop: PlannerStop) => void;
  onDrop?: (stop: PlannerStop) => void;
  onDragEnd?: () => void;
};

export function TimelineStopCard({
  stop,
  index,
  last,
  moveModeLabel = null,
  moveMinutes,
  freeTime = null,
  parkingHint = null,
  dayLocked = false,
  unscheduled = false,
  children,
  accent = null,
  onEdit,
  onDelete,
  onOpenDetail,
  editing = false,
  draggable = false,
  dragging = false,
  dropTarget = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: TimelineStopCardProps) {
  const t = useT();
  const [lang] = useLanguage();
  const style = {
    "--timeline-accent": accent?.solid ?? "#0f172a",
    "--timeline-accent-deep": accent?.deep ?? "#1d4ed8",
    "--timeline-soft": accent?.soft ?? "rgba(219, 234, 254, 0.22)",
    "--timeline-border": accent?.border ?? "rgba(27, 31, 35, 0.06)",
    "--timeline-glow": accent?.glow ?? "rgba(15, 23, 42, 0.08)",
  } as CSSProperties;

  return (
    <div className="timeline-stop" style={style}>
      <div className="timeline-stop__index">{index}</div>
      {!last ? <div className="timeline-stop__line" /> : null}
      <article
        className={[
          "timeline-stop__card",
          editing ? "is-editing" : "",
          draggable ? "is-draggable" : "",
          dragging ? "is-dragging" : "",
          dropTarget ? "is-drop-target" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        draggable={draggable}
        onDragStart={() => onDragStart?.(stop)}
        onDragOver={(event) => {
          if (!draggable) {
            return;
          }
          event.preventDefault();
          onDragOver?.(stop);
        }}
        onDrop={(event) => {
          if (!draggable) {
            return;
          }
          event.preventDefault();
          onDrop?.(stop);
        }}
        onDragEnd={onDragEnd}
      >
        <div className="timeline-stop__header">
          <div>
            <h3>{stop.name}</h3>
          </div>
          <div className="timeline-stop__header-actions">
            {onOpenDetail ? (
              <button
                type="button"
                className="timeline-stop__ghost"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenDetail(stop);
                }}
              >
                {t("planner.stop.details")}
              </button>
            ) : null}
            {unscheduled ? <span>{t("planner.stop.unscheduled")}</span> : <time>{stop.time}</time>}
          </div>
        </div>

        <div className="timeline-stop__details">
          {stop.address ? <span>{stop.address}</span> : null}
          <span>{t("planner.stop.stay", { duration: formatDuration(stop.stayMinutes, lang) })}</span>
          {stop.distanceKm ? <span>{t("planner.stop.distance", { km: stop.distanceKm.toFixed(1) })}</span> : null}
          {stop.forked ? <span className="status-chip">{t("planner.stop.forked")}</span> : null}
          {dayLocked ? <span className="status-chip">{t("planner.stop.dayLocked")}</span> : null}
          {parkingHint ? <span className="status-chip">{parkingHint}</span> : null}
        </div>

        {children}

        {onEdit || onDelete ? (
          <div className="timeline-stop__actions">
            {onEdit ? (
              <button type="button" onClick={() => onEdit(stop)}>
                <PencilLine size={14} />
                {t("common.edit")}
              </button>
            ) : null}
            {onDelete ? (
              <button type="button" className="is-danger" onClick={() => onDelete(stop)}>
                <Trash2 size={14} />
                {t("common.delete")}
              </button>
            ) : null}
          </div>
        ) : null}
      </article>

      {!last && moveMinutes !== null ? (
        <div className="timeline-stop__move">
          <Navigation size={12} />
          {moveModeLabel ? `${moveModeLabel} · ` : ""}
          {t("planner.move", { duration: formatDuration(moveMinutes, lang) })}
        </div>
      ) : null}
      {!last && freeTime ? (
        <div className="timeline-stop__free-time">
          <Clock3 size={12} aria-hidden="true" />
          <span>{t(freeTime.meal ? `planner.freeTime.${freeTime.meal}` : "planner.freeTime", {
            duration: formatDuration(freeTime.minutes, lang),
          })}</span>
        </div>
      ) : null}
    </div>
  );
}
