// Initial solution: seeded cheapest insertion, most constrained stops first.
import { allowedOnDay } from "./solution.js";

function openDayCount(model, place) {
  if (place.intervals === null) return model.days.length;
  return model.days.filter((day) => place.intervals[day.weekday].length > 0).length;
}

export function buildInitialState(model, evaluator, random) {
  const order = random.shuffle(model.places.map((place) => place.index));
  const rank = (place) => [place.fixedDay === null ? 1 : 0, openDayCount(model, place)];
  order.sort((left, right) => {
    const [fixedLeft, openLeft] = rank(model.places[left]);
    const [fixedRight, openRight] = rank(model.places[right]);
    return fixedLeft - fixedRight || openLeft - openRight;
  });

  const state = evaluator.createState(
    model.days.map(() => []),
    [],
  );
  for (const placeIndex of order) {
    insertCheapest(model, evaluator, state, placeIndex);
  }
  return state;
}

// Inserts a place (not currently in state) at its cheapest day/position or in the pool.
export function insertCheapest(model, evaluator, state, placeIndex) {
  const place = model.places[placeIndex];
  const poolWith = [...state.pool, placeIndex];
  let best = { proposal: evaluator.propose(state, [], poolWith.length), pool: poolWith };
  for (let dayIndex = 0; dayIndex < model.days.length; dayIndex += 1) {
    if (!allowedOnDay(place, dayIndex)) continue;
    const current = state.days[dayIndex];
    for (let position = 0; position <= current.length; position += 1) {
      const next = [...current.slice(0, position), placeIndex, ...current.slice(position)];
      const proposal = evaluator.propose(state, [[dayIndex, next]], state.pool.length);
      if (proposal.total < best.proposal.total) {
        best = { proposal, pool: state.pool };
      }
    }
  }
  evaluator.commit(state, best.proposal, best.pool);
}
