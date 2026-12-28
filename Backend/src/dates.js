// Simple date helper functions for school days.
// We store dates as strings like "2026-12-28" (YYYY-MM-DD).

export const TERM_DAYS = 60;

// Figure out which school term we are in based on the current month.
function getCurrentTerm() {
  const month = new Date().getMonth() + 1; // 1 = Jan ... 12 = Dec
  if (month >= 9) return 'Autumn';
  if (month >= 5) return 'Summer';
  return 'Spring';
}

export const TERM = getCurrentTerm();

// Convert a JavaScript Date object into "YYYY-MM-DD".
export function toIsoDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Check if a string looks like "YYYY-MM-DD".
export function isIsoDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// Add (or subtract) days from a "YYYY-MM-DD" string.
// Using "T12:00:00" (noon) prevents timezone bugs that shift the date by 1 day.
export function addDays(dayString, numberOfDays) {
  const date = new Date(`${dayString}T12:00:00`);
  date.setDate(date.getDate() + numberOfDays);
  return toIsoDay(date);
}

// Returns true if the day is Saturday (6) or Sunday (0).
export function isWeekend(dayString) {
  const dayOfWeek = new Date(`${dayString}T12:00:00`).getDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

// Returns today if it's Monday–Friday. On Saturday/Sunday, returns Friday.
export function schoolDay(date = new Date()) {
  let current = toIsoDay(date);
  while (isWeekend(current)) {
    current = addDays(current, -1);
  }
  return current;
}

// Returns the last `count` school days (Mon–Fri), oldest first.
export function lastSchoolDays(count, endDay = schoolDay()) {
  const days = [];
  let cursor = endDay;

  while (days.length < count) {
    if (!isWeekend(cursor)) {
      days.push(cursor);
    }
    cursor = addDays(cursor, -1);
  }

  return days.reverse();
}

// Convert a date string to 1 (Monday) through 5 (Friday).
export function weekdayNumber(dayString = schoolDay()) {
  const dayOfWeek = new Date(`${dayString}T12:00:00`).getDay();
  if (dayOfWeek >= 1 && dayOfWeek <= 5) {
    return dayOfWeek;
  }
  return 5; // Default to Friday on weekends
}
