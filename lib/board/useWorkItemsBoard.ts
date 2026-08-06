"use client";

import { useQuery } from "@tanstack/react-query";
import type { BoardFilter } from "@/lib/workItems/schemas";

export type BoardWorkItem = {
  id: string;
  projectId: string;
  shortRef: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  priority: string;
  clientImpact: string;
  submittedByName: string | null;
  submittedByEmail: string | null;
  accessLinkId: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

const POLL_INTERVAL_MS = 15_000;

export function buildBoardQueryString(filters: BoardFilter): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

// SPEC.md: "TanStack Query for client-side polling" — the approved stack
// has no websocket/SSE layer, so this is how the owner sees a client's new
// submission without a manual refresh.
export function useWorkItemsBoard(filters: BoardFilter) {
  return useQuery({
    queryKey: ["work-items", filters],
    queryFn: async (): Promise<BoardWorkItem[]> => {
      const response = await fetch(`/api/work-items${buildBoardQueryString(filters)}`);
      if (!response.ok) throw new Error("Could not load the board.");
      const data = await response.json();
      return data.workItems;
    },
    refetchInterval: POLL_INTERVAL_MS,
  });
}
