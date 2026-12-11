// Briefing notes: facts taken from the final simulated schedule only.
import { isClosedAllDay } from "./openingHours.js";

const WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"];
const MIN_WAIT_NOTE_MINUTES = 10;

function formatMinute(minute) {
  const rounded = Math.round(minute);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatKm(km) {
  return `${(Math.round(km * 10) / 10).toFixed(1)}km`;
}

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
        message: `${day}일차에 식사 장소가 배치되지 않은 시간대가 ${evaluation.mealMisses}개 있음`,
      });
    }

    for (const visit of sim.visits) {
      const place = places[visit.placeIndex];
      if (visit.wait >= MIN_WAIT_NOTE_MINUTES) {
        const reason = visit.isMealWait ? "식사 시간" : "개점";
        notes.push({
          kind: "wait",
          stopId: place.id,
          day,
          message: `${place.name} ${reason}(${formatMinute(visit.arrive)})까지 ${Math.round(visit.wait)}분 대기`,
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
            message: `${place.name}은(는) ${names} 휴무이며 여행 ${day}일차에 방문`,
          });
        }
      }
    }

    if (sim.visits.length > 0) {
      notes.push({
        kind: "walk",
        day,
        message: `${day}일차 도보 합계 ${formatKm(sim.walkKm)}`,
      });
    }
  });

  for (const place of unscheduled) {
    const allDaysClosed =
      place.intervals !== null &&
      model.days.every(
        (day, dayIndex) =>
          (place.fixedDay !== null && dayIndex + 1 !== place.fixedDay) ||
          isClosedAllDay(place.intervals[day.weekday]),
      );
    notes.push({
      kind: "unscheduled",
      stopId: place.id,
      message: allDaysClosed
        ? `${place.name}은(는) 방문 가능한 여행 날짜에 모두 휴무`
        : `${place.name}은(는) 최종 일정에 배치되지 않음`,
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
