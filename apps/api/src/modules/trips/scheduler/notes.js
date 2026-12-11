// Briefing notes: facts taken from the final simulated schedule only.
import { isClosedAllDay } from "./openingHours.js";

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];
const MIN_WAIT_NOTE_MINUTES = 10;

export function formatMinute(minute) {
  const rounded = Math.round(minute);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatKm(km) {
  return `${(Math.round(km * 10) / 10).toFixed(1)}km`;
}

// dayResults: [{ sim, evaluation }] per day; unscheduled: [{ place, reason }].
export function buildNotes(model, dayResults, unscheduled) {
  const notes = [];
  const { places } = model;

  dayResults.forEach(({ sim, evaluation }, dayIndex) => {
    const day = dayIndex + 1;
    for (const [label, position] of [
      ["점심", evaluation.meals.lunch],
      ["저녁", evaluation.meals.dinner],
    ]) {
      if (position < 0) continue;
      const visit = sim.visits[position];
      const place = places[visit.placeIndex];
      notes.push({
        kind: "meal",
        stopId: place.id,
        day,
        message: `${day}일차 ${label}: ${place.name} ${formatMinute(visit.arrive)}`,
      });
    }
    if (evaluation.mealMisses > 0) {
      notes.push({
        kind: "meal_missing",
        day,
        message: `${day}일차에는 식사 시간대에 맞는 식당이 없음`,
      });
    }

    for (const visit of sim.visits) {
      const place = places[visit.placeIndex];
      if (visit.wait >= MIN_WAIT_NOTE_MINUTES) {
        notes.push({
          kind: "wait",
          stopId: place.id,
          day,
          message: `${place.name} 개점(${formatMinute(visit.arrive)})까지 ${Math.round(visit.wait)}분 대기`,
        });
      }
      if (place.intervals !== null && place.fixedDay === null) {
        const closedWeekdays = [
          ...new Set(
            model.days
              .filter((tripDay) => isClosedAllDay(place.intervals[tripDay.weekday]))
              .map((tripDay) => tripDay.weekday),
          ),
        ];
        if (closedWeekdays.length > 0) {
          const names = closedWeekdays.map((weekday) => `${WEEKDAY_NAMES[weekday]}요일`).join("·");
          notes.push({
            kind: "closed_day",
            stopId: place.id,
            day,
            message: `${place.name}은(는) ${names} 휴무라 ${day}일차에 배치`,
          });
        }
      }
    }

    if (sim.visits.length > 0) {
      const over = sim.walkKm > model.prefs.maxWalkKmPerDay;
      notes.push({
        kind: "walk",
        day,
        message:
          `${day}일차 도보 합계 ${formatKm(sim.walkKm)}` +
          (over ? ` (하루 상한 ${formatKm(model.prefs.maxWalkKmPerDay)} 초과)` : ""),
      });
    }
    if (sim.overtimeMinutes >= 1) {
      notes.push({
        kind: "overtime",
        day,
        message: `${day}일차 일정이 종료 시각보다 ${Math.round(sim.overtimeMinutes)}분 늦게 끝남`,
      });
    }
  });

  for (const { place, reason } of unscheduled) {
    notes.push({
      kind: "unscheduled",
      stopId: place.id,
      message:
        reason === "closed"
          ? `${place.name}은(는) 여행 날짜의 영업시간에 방문할 수 없어 일정에서 뺌`
          : `${place.name}은(는) 하루 일정 시간 안에 넣을 수 없어 일정에서 뺌`,
    });
  }

  for (const place of places) {
    if (place.fixedDayInvalid) {
      notes.push({
        kind: "fixed_day_ignored",
        stopId: place.id,
        message: `${place.name}의 고정 일차가 여행 기간 밖이라 고정을 적용하지 않음`,
      });
    }
  }

  return notes;
}
