import type { workItemStatusEnum } from "@/db/schema";

type Status = (typeof workItemStatusEnum.enumValues)[number];

export const BOARD_COLUMNS = ["new", "in_progress", "blocked", "done"] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

// The board shows four columns; the database still stores all six statuses.
// `ready_to_test` and `declined` are real states the owner still sets — they
// just live *inside* a column as a chip rather than owning a column of their
// own. Changing this map is the only thing needed to re-split them later.
const STATUS_TO_COLUMN: Record<Status, BoardColumn> = {
  new: "new",
  in_progress: "in_progress",
  ready_to_test: "in_progress",
  needs_info: "blocked",
  done: "done",
  declined: "done",
};

// Dropping a card on a column has to resolve to exactly one status. It picks
// the column's primary status — the unambiguous one a drag should mean.
const COLUMN_PRIMARY_STATUS: Record<BoardColumn, Status> = {
  new: "new",
  in_progress: "in_progress",
  blocked: "needs_info",
  done: "done",
};

// Statuses that share a column with the primary one. Rendered as a chip so a
// card in "In progress" still reads as ready to test at a glance.
const SECONDARY_STATUSES: Status[] = ["ready_to_test", "declined"];

export function columnForStatus(status: Status): BoardColumn {
  return STATUS_TO_COLUMN[status] ?? "new";
}

export function primaryStatusForColumn(column: BoardColumn): Status {
  return COLUMN_PRIMARY_STATUS[column];
}

export function isSecondaryStatus(status: Status): boolean {
  return SECONDARY_STATUSES.includes(status);
}

// A drag that wouldn't change anything shouldn't fire a mutation — dropping a
// `ready_to_test` card back into "In progress" must not silently demote it.
export function statusForDrop(current: Status, column: BoardColumn): Status | null {
  if (columnForStatus(current) === column) return null;
  return primaryStatusForColumn(column);
}

// "Blocked" is how the owner thinks about it. "Needs you" is how the client
// experiences the same column — it's the only one that is a to-do for them.
export const OWNER_COLUMN_LABELS: Record<BoardColumn, string> = {
  new: "New",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

export const CLIENT_COLUMN_LABELS: Record<BoardColumn, string> = {
  new: "New",
  in_progress: "In progress",
  blocked: "Needs you",
  done: "Done",
};

// Column accent reuses the existing --status-* tokens so the four columns stay
// in step with the badges rendered inside them.
export const COLUMN_TONE: Record<BoardColumn, { bar: string; dot: string; text: string }> = {
  new: { bar: "bg-status-new", dot: "bg-status-new", text: "text-status-new" },
  in_progress: {
    bar: "bg-status-progress",
    dot: "bg-status-progress",
    text: "text-status-progress",
  },
  blocked: { bar: "bg-status-info", dot: "bg-status-info", text: "text-status-info" },
  done: { bar: "bg-status-done", dot: "bg-status-done", text: "text-status-done" },
};

export function groupByColumn<T extends { status: string }>(items: T[]): Record<BoardColumn, T[]> {
  const grouped: Record<BoardColumn, T[]> = { new: [], in_progress: [], blocked: [], done: [] };
  for (const item of items) {
    grouped[columnForStatus(item.status as Status)].push(item);
  }
  return grouped;
}
