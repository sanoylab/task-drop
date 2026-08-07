import type { workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { columnForStatus, type BoardColumn } from "@/lib/workItems/columns";

type Status = (typeof workItemStatusEnum.enumValues)[number];

export type ClientRequest = {
  id: string;
  shortRef: string;
  title: string;
  status: Status;
  type: (typeof workItemTypeEnum.enumValues)[number];
  createdAt: string;
  updatedAt: string;
};

export type StageFilter = BoardColumn | "all";
export type SortOrder = "recent" | "oldest" | "newest";

export const SORT_LABELS: Record<SortOrder, string> = {
  recent: "Recently updated",
  newest: "Newest first",
  oldest: "Oldest first",
};

// Search covers the two things a person actually remembers about a request:
// roughly what it was called, and its reference. Matching is case-insensitive
// and ignores a leading "#" so pasting "#DEMO-12" or "demo-12" both work.
export function matchesQuery(item: ClientRequest, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase().replace(/^#/, "");
  if (!query) return true;
  return (
    item.title.toLowerCase().includes(query) || item.shortRef.toLowerCase().includes(query)
  );
}

function time(value: string): number {
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function sortRequests(items: ClientRequest[], order: SortOrder): ClientRequest[] {
  const sorted = [...items];
  switch (order) {
    case "oldest":
      return sorted.sort((a, b) => time(a.createdAt) - time(b.createdAt));
    case "newest":
      return sorted.sort((a, b) => time(b.createdAt) - time(a.createdAt));
    case "recent":
    default:
      return sorted.sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
  }
}

export function filterRequests(
  items: ClientRequest[],
  options: { query?: string; stage?: StageFilter; sort?: SortOrder },
): ClientRequest[] {
  const { query = "", stage = "all", sort = "recent" } = options;
  const filtered = items.filter(
    (item) =>
      matchesQuery(item, query) && (stage === "all" || columnForStatus(item.status) === stage),
  );
  return sortRequests(filtered, sort);
}

// Counts are taken from the *unfiltered* set for the stage chips, so the
// numbers don't collapse to zero the moment someone picks a stage — the chips
// are navigation, not a readout of the current filter.
export function countByStage(items: ClientRequest[]): Record<StageFilter, number> {
  const counts: Record<StageFilter, number> = {
    all: items.length,
    new: 0,
    in_progress: 0,
    blocked: 0,
    done: 0,
  };
  for (const item of items) counts[columnForStatus(item.status)] += 1;
  return counts;
}
