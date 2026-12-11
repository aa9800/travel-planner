import type { PlannerStop } from "@travel/shared";
import { useT } from "@/i18n/LanguageProvider";
import { getStopDisplayDay, isStopDayFixed } from "@/lib/stopDaySelection";

type StopDayChipsProps = {
  stop: Pick<PlannerStop, "categoryKey" | "dayNumber" | "dayLocked">;
  days: number[];
  onChange: (day: number | null) => void;
};

export function StopDayChips({ stop, days, onChange }: StopDayChipsProps) {
  const t = useT();
  const selectedDay = isStopDayFixed(stop) ? getStopDisplayDay(stop, days.length) : null;
  const isLodging = stop.categoryKey === "lodging";

  return (
    <div className="setup-day-picker">
      <div className="visit-time-mode" role="group" aria-label={t("setup.day")}>
        {[null, ...days].map((day) => {
          const selected = day === selectedDay;
          return (
            <button
              key={day ?? "auto"}
              type="button"
              className={`visit-time-mode__button${selected ? " is-active" : ""}`}
              aria-pressed={selected}
              disabled={day === null && isLodging}
              onClick={() => {
                if (!selected) onChange(day);
              }}
            >
              {day === null ? t("setup.auto") : t("setup.dayChip", { day })}
            </button>
          );
        })}
      </div>
      {isLodging ? <p className="planner-field__hint">{t("setup.lodgingDayHint")}</p> : null}
    </div>
  );
}
