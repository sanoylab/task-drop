import { describe, expect, it } from "vitest";
import {
  countByStage,
  filterRequests,
  matchesQuery,
  sortRequests,
  type ClientRequest,
} from "./request-filters";

function make(overrides: Partial<ClientRequest> & { id: string }): ClientRequest {
  return {
    shortRef: "DEMO-1",
    title: "Something is broken",
    status: "new",
    type: "bug",
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

const items: ClientRequest[] = [
  make({ id: "a", shortRef: "DEMO-1", title: "Login button does nothing", status: "new",
         createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-05T00:00:00.000Z" }),
  make({ id: "b", shortRef: "DEMO-2", title: "Add a remember me checkbox", status: "in_progress",
         createdAt: "2026-08-02T00:00:00.000Z", updatedAt: "2026-08-03T00:00:00.000Z" }),
  make({ id: "c", shortRef: "DEMO-3", title: "Which browsers?", status: "needs_info",
         createdAt: "2026-08-03T00:00:00.000Z", updatedAt: "2026-08-06T00:00:00.000Z" }),
  make({ id: "d", shortRef: "DEMO-4", title: "Search bar placement", status: "ready_to_test",
         createdAt: "2026-08-04T00:00:00.000Z", updatedAt: "2026-08-04T00:00:00.000Z" }),
  make({ id: "e", shortRef: "DEMO-5", title: "Typo in footer", status: "done",
         createdAt: "2026-08-05T00:00:00.000Z", updatedAt: "2026-08-05T12:00:00.000Z" }),
  make({ id: "f", shortRef: "DEMO-6", title: "Dark theme", status: "declined",
         createdAt: "2026-08-06T00:00:00.000Z", updatedAt: "2026-08-06T06:00:00.000Z" }),
];

describe("matchesQuery", () => {
  it("matches on title, case-insensitively", () => {
    expect(matchesQuery(items[0], "LOGIN")).toBe(true);
    expect(matchesQuery(items[0], "nothing")).toBe(true);
    expect(matchesQuery(items[0], "checkbox")).toBe(false);
  });

  it("matches on the short reference", () => {
    expect(matchesQuery(items[2], "demo-3")).toBe(true);
    expect(matchesQuery(items[2], "DEMO-3")).toBe(true);
  });

  // People paste the ref straight out of an email, often with a leading hash.
  it("tolerates a leading # and surrounding whitespace", () => {
    expect(matchesQuery(items[2], "#DEMO-3")).toBe(true);
    expect(matchesQuery(items[2], "  demo-3  ")).toBe(true);
  });

  it("treats an empty query as matching everything", () => {
    expect(matchesQuery(items[0], "")).toBe(true);
    expect(matchesQuery(items[0], "   ")).toBe(true);
  });
});

describe("sortRequests", () => {
  it("orders by most recently updated by default", () => {
    // f (Aug 6, 06:00) is more recent than c (Aug 6, 00:00) — descending by
    // updatedAt, not by date alone.
    expect(sortRequests(items, "recent").map((i) => i.id)).toEqual(["f", "c", "e", "a", "d", "b"]);
  });

  it("orders by newest and oldest creation", () => {
    expect(sortRequests(items, "newest")[0].id).toBe("f");
    expect(sortRequests(items, "oldest")[0].id).toBe("a");
  });

  it("does not mutate the input array", () => {
    const original = items.map((i) => i.id);
    sortRequests(items, "oldest");
    expect(items.map((i) => i.id)).toEqual(original);
  });

  it("survives an unparseable timestamp instead of producing NaN ordering", () => {
    const broken = [make({ id: "x", updatedAt: "not-a-date" }), items[2]];
    expect(() => sortRequests(broken, "recent")).not.toThrow();
    expect(sortRequests(broken, "recent")).toHaveLength(2);
  });
});

describe("filterRequests", () => {
  it("filters by stage using the four-column mapping", () => {
    // ready_to_test lives in the In progress column, declined in Done.
    expect(filterRequests(items, { stage: "in_progress" }).map((i) => i.id).sort()).toEqual(["b", "d"]);
    expect(filterRequests(items, { stage: "done" }).map((i) => i.id).sort()).toEqual(["e", "f"]);
    expect(filterRequests(items, { stage: "blocked" }).map((i) => i.id)).toEqual(["c"]);
  });

  it("combines query and stage", () => {
    expect(filterRequests(items, { query: "typo", stage: "done" }).map((i) => i.id)).toEqual(["e"]);
    expect(filterRequests(items, { query: "typo", stage: "new" })).toHaveLength(0);
  });

  it("returns everything for the default options", () => {
    expect(filterRequests(items, {})).toHaveLength(items.length);
  });
});

describe("countByStage", () => {
  it("counts every stage plus a total", () => {
    expect(countByStage(items)).toEqual({ all: 6, new: 1, in_progress: 2, blocked: 1, done: 2 });
  });

  it("returns zeroes rather than missing keys for an empty list", () => {
    expect(countByStage([])).toEqual({ all: 0, new: 0, in_progress: 0, blocked: 0, done: 0 });
  });
});
