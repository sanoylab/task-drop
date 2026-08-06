import { describe, expect, it } from "vitest";
import { workItemStatusEnum } from "@/db/schema";
import {
  BOARD_COLUMNS,
  CLIENT_COLUMN_LABELS,
  COLUMN_TONE,
  OWNER_COLUMN_LABELS,
  columnForStatus,
  groupByColumn,
  isSecondaryStatus,
  primaryStatusForColumn,
  statusForDrop,
} from "./columns";

describe("board columns", () => {
  it("maps every stored status to exactly one column", () => {
    for (const status of workItemStatusEnum.enumValues) {
      const column = columnForStatus(status);
      expect(BOARD_COLUMNS).toContain(column);
    }
  });

  it("collapses the six statuses onto the four agreed columns", () => {
    expect(columnForStatus("new")).toBe("new");
    expect(columnForStatus("in_progress")).toBe("in_progress");
    expect(columnForStatus("ready_to_test")).toBe("in_progress");
    expect(columnForStatus("needs_info")).toBe("blocked");
    expect(columnForStatus("done")).toBe("done");
    expect(columnForStatus("declined")).toBe("done");
  });

  it("round-trips each column through its primary status", () => {
    for (const column of BOARD_COLUMNS) {
      expect(columnForStatus(primaryStatusForColumn(column))).toBe(column);
    }
  });

  it("treats ready_to_test and declined as secondary, everything else as primary", () => {
    expect(isSecondaryStatus("ready_to_test")).toBe(true);
    expect(isSecondaryStatus("declined")).toBe(true);
    expect(isSecondaryStatus("new")).toBe(false);
    expect(isSecondaryStatus("in_progress")).toBe(false);
    expect(isSecondaryStatus("needs_info")).toBe(false);
    expect(isSecondaryStatus("done")).toBe(false);
  });

  describe("statusForDrop", () => {
    it("returns the column's primary status when the column changes", () => {
      expect(statusForDrop("new", "in_progress")).toBe("in_progress");
      expect(statusForDrop("in_progress", "blocked")).toBe("needs_info");
      expect(statusForDrop("needs_info", "done")).toBe("done");
    });

    it("returns null for a drop into the column the item is already in", () => {
      expect(statusForDrop("new", "new")).toBeNull();
      expect(statusForDrop("needs_info", "blocked")).toBeNull();
    });

    // The regression this function exists to prevent: ready_to_test lives in
    // the In progress column, so dropping it there must not demote it back to
    // plain in_progress.
    it("does not demote a secondary status dropped into its own column", () => {
      expect(statusForDrop("ready_to_test", "in_progress")).toBeNull();
      expect(statusForDrop("declined", "done")).toBeNull();
    });

    it("still moves a secondary status out of its column", () => {
      expect(statusForDrop("ready_to_test", "done")).toBe("done");
      expect(statusForDrop("declined", "new")).toBe("new");
    });
  });

  describe("groupByColumn", () => {
    it("buckets items and always returns all four keys", () => {
      const grouped = groupByColumn([
        { status: "new" },
        { status: "ready_to_test" },
        { status: "in_progress" },
        { status: "declined" },
      ]);

      expect(Object.keys(grouped).sort()).toEqual([...BOARD_COLUMNS].sort());
      expect(grouped.new).toHaveLength(1);
      expect(grouped.in_progress).toHaveLength(2);
      expect(grouped.blocked).toHaveLength(0);
      expect(grouped.done).toHaveLength(1);
    });

    it("preserves input order within a column", () => {
      const grouped = groupByColumn([
        { status: "in_progress", id: "a" },
        { status: "ready_to_test", id: "b" },
        { status: "in_progress", id: "c" },
      ]);
      expect(grouped.in_progress.map((i) => i.id)).toEqual(["a", "b", "c"]);
    });
  });

  it("labels only the blocked column differently for clients", () => {
    expect(OWNER_COLUMN_LABELS.blocked).toBe("Blocked");
    expect(CLIENT_COLUMN_LABELS.blocked).toBe("Needs you");
    for (const column of BOARD_COLUMNS) {
      if (column === "blocked") continue;
      expect(OWNER_COLUMN_LABELS[column]).toBe(CLIENT_COLUMN_LABELS[column]);
    }
  });

  it("gives every column a tone", () => {
    for (const column of BOARD_COLUMNS) {
      expect(COLUMN_TONE[column].bar).toMatch(/^bg-status-/);
    }
  });
});
