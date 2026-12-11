// Solution state (stop order per day + unscheduled pool) with cached per-day costs.
import { evaluateDay, evaluateTripTerms } from "./objective.js";
import { simulateDay } from "./simulate.js";

export function createEvaluator(model, slots) {
  const hasStart = model.startMatrixIndex >= 0;
  const dayCount = model.days.length;

  // Day d starts at the start point, else at the last stop of the nearest earlier non-empty day,
  // else at its own first stop.
  function anchorFor(days, dayIndex) {
    if (hasStart) return model.startMatrixIndex;
    for (let previous = dayIndex - 1; previous >= 0; previous -= 1) {
      const order = days[previous];
      if (order.length > 0) return model.places[order[order.length - 1]].matrixIndex;
    }
    return -1;
  }

  function simulate(days, dayIndex) {
    return simulateDay(model, dayIndex, days[dayIndex], anchorFor(days, dayIndex));
  }

  function dayCost(days, dayIndex) {
    return evaluateDay(model, simulate(days, dayIndex), slots[dayIndex]).cost;
  }

  function tripTerms(days, poolSize) {
    return evaluateTripTerms(
      days.map((order) => order.length),
      poolSize,
    );
  }

  function sumCosts(dayCosts) {
    let total = 0;
    for (const cost of dayCosts) total += cost;
    return total;
  }

  function createState(days, pool) {
    const dayCosts = days.map((_, dayIndex) => dayCost(days, dayIndex));
    return {
      days,
      pool,
      dayCosts,
      total: sumCosts(dayCosts) + tripTerms(days, pool.length),
    };
  }

  // changes: [[dayIndex, newOrder], ...]. Returns { total, days, dayCosts } without mutating state.
  function propose(state, changes, poolSize) {
    const days = state.days.slice();
    let firstChanged = dayCount;
    for (const [dayIndex, order] of changes) {
      days[dayIndex] = order;
      if (dayIndex < firstChanged) firstChanged = dayIndex;
    }
    const dayCosts = state.dayCosts.slice();
    if (hasStart) {
      for (const [dayIndex] of changes) dayCosts[dayIndex] = dayCost(days, dayIndex);
    } else {
      for (let dayIndex = firstChanged; dayIndex < dayCount; dayIndex += 1) {
        dayCosts[dayIndex] = dayCost(days, dayIndex);
      }
    }
    return { days, dayCosts, total: sumCosts(dayCosts) + tripTerms(days, poolSize) };
  }

  function commit(state, proposal, pool) {
    state.days = proposal.days;
    state.dayCosts = proposal.dayCosts;
    state.total = proposal.total;
    state.pool = pool;
  }

  function cloneState(state) {
    return {
      days: state.days.map((order) => order.slice()),
      pool: state.pool.slice(),
      dayCosts: state.dayCosts.slice(),
      total: state.total,
    };
  }

  return { anchorFor, simulate, createState, propose, commit, cloneState };
}

// Whether place may be placed on dayIndex (-1 = unscheduled pool, always allowed).
export function allowedOnDay(place, dayIndex) {
  return dayIndex < 0 || place.fixedDay === null || place.fixedDay === dayIndex + 1;
}
