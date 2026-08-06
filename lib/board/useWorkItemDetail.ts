"use client";

import { useQuery } from "@tanstack/react-query";
import type { TimelineActivityEvent, TimelineComment } from "@/lib/workItems/timeline";
import type { BoardWorkItem } from "./useWorkItemsBoard";

export function useWorkItemDetail(id: string | null) {
  return useQuery({
    queryKey: ["work-item-detail", id],
    queryFn: async (): Promise<{ workItem: BoardWorkItem; events: TimelineActivityEvent[]; comments: TimelineComment[] }> => {
      const [itemResponse, activityResponse, commentsResponse] = await Promise.all([
        fetch(`/api/work-items/${id}`),
        fetch(`/api/work-items/${id}/activity`),
        fetch(`/api/work-items/${id}/comments`),
      ]);
      if (!itemResponse.ok || !activityResponse.ok || !commentsResponse.ok) {
        throw new Error("Could not load this item.");
      }
      const { workItem } = await itemResponse.json();
      const { events } = await activityResponse.json();
      const { comments } = await commentsResponse.json();
      return { workItem, events, comments };
    },
    enabled: id !== null,
  });
}
