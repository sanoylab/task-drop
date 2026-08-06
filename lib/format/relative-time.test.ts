import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./relative-time";

// A fixed reference point so these never depend on the wall clock.
const NOW = new Date("2026-08-06T12:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe("formatRelativeTime", () => {
  it("collapses anything under a minute to 'just now'", () => {
    expect(formatRelativeTime(NOW, NOW)).toBe("just now");
    expect(formatRelativeTime(ago(30_000), NOW)).toBe("just now");
  });

  it("scales through minutes, hours, days, weeks, months and years", () => {
    expect(formatRelativeTime(ago(5 * 60_000), NOW)).toBe("5 minutes ago");
    expect(formatRelativeTime(ago(3 * 3_600_000), NOW)).toBe("3 hours ago");
    expect(formatRelativeTime(ago(3 * 86_400_000), NOW)).toBe("3 days ago");
    expect(formatRelativeTime(ago(14 * 86_400_000), NOW)).toBe("2 weeks ago");
    expect(formatRelativeTime(ago(90 * 86_400_000), NOW)).toBe("3 months ago");
    expect(formatRelativeTime(ago(800 * 86_400_000), NOW)).toBe("2 years ago");
  });

  it("uses friendly wording where Intl offers it", () => {
    expect(formatRelativeTime(ago(86_400_000), NOW)).toBe("yesterday");
  });

  it("accepts ISO strings and epoch numbers, not just Dates", () => {
    expect(formatRelativeTime(ago(2 * 3_600_000).toISOString(), NOW)).toBe("2 hours ago");
    expect(formatRelativeTime(ago(2 * 3_600_000).getTime(), NOW)).toBe("2 hours ago");
  });

  it("handles future timestamps without producing '-3 days ago'", () => {
    const future = new Date(NOW.getTime() + 3 * 86_400_000);
    expect(formatRelativeTime(future, NOW)).toBe("in 3 days");
  });

  it("returns an empty string for an unparseable value rather than 'Invalid Date'", () => {
    expect(formatRelativeTime("not a date", NOW)).toBe("");
  });
});
