const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// Client-facing timestamps read as "3 days ago", not "06/08/2026, 14:31".
// `now` is a parameter rather than an implicit Date.now() so this is testable
// without freezing the clock. Safe to call during a server render: the client
// pages are Server Components, so there is no client re-render to disagree
// with the string produced here.
export function formatRelativeTime(value: Date | string | number, now: Date | number = Date.now()): string {
  const then = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(then)) return "";

  const nowMs = now instanceof Date ? now.getTime() : now;
  const diff = nowMs - then;
  const abs = Math.abs(diff);

  // Under a minute reads better as words than as "in 0 seconds".
  if (abs < MINUTE) return "just now";

  const sign = diff >= 0 ? -1 : 1;
  const pick = (unit: Intl.RelativeTimeFormatUnit, ms: number) =>
    formatter.format(sign * Math.round(abs / ms), unit);

  if (abs < HOUR) return pick("minute", MINUTE);
  if (abs < DAY) return pick("hour", HOUR);
  if (abs < WEEK) return pick("day", DAY);
  if (abs < MONTH) return pick("week", WEEK);
  if (abs < YEAR) return pick("month", MONTH);
  return pick("year", YEAR);
}
