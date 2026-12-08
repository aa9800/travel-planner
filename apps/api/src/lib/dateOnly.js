// Calendar dates (MySQL DATE) travel as "YYYY-MM-DD" strings so no timezone can shift them.
// The pool sets dateStrings: ["DATE"]; these helpers also accept a Date and read its local fields.

function parts(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (match) {
      return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

const pad = (number) => String(number).padStart(2, "0");

export function toDateOnly(value) {
  const p = parts(value);
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : "";
}

export function formatDotDate(value) {
  const p = parts(value);
  return p ? `${p.year}.${pad(p.month)}.${pad(p.day)}` : "";
}

export function dayOfMonth(value) {
  const p = parts(value);
  return p ? String(p.day) : "";
}

export function monthShort(value) {
  const p = parts(value);
  return p ? new Date(p.year, p.month - 1, 1).toLocaleString("en-US", { month: "short" }) : "";
}

// Today's calendar date on the server's own clock (toISOString would give the UTC date).
export function todayLocal() {
  return toDateOnly(new Date());
}

// Adds whole days to a calendar date without passing through UTC.
export function addDaysToDate(value, offset) {
  const p = parts(value);
  if (!p) {
    return todayLocal();
  }

  return toDateOnly(new Date(p.year, p.month - 1, p.day + offset));
}
