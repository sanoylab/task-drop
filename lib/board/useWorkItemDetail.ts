"use client";

import { useQuery } from "@tanstack/react-query";
import type { TimelineActivityEvent, TimelineComment } from "@/lib/workItems/timeline";
import type { BoardWorkItem } from "./useWorkItemsBoard";

export type WorkItemAttachment = {
  id: string;
  kind: "image" | "audio" | "file";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  transcriptStatus: string;
  transcriptText: string | null;
};

export function useWorkItemDetail(id: string | null) {
  return useQuery({
    queryKey: ["work-item-detail", id],
    queryFn: async (): Promise<{
      workItem: BoardWorkItem;
      events: TimelineActivityEvent[];
      comments: TimelineComment[];
      attachments: WorkItemAttachment[];
    }> => {
      const [itemResponse, activityResponse, commentsResponse] = await Promise.all([
        fetch(`/api/work-items/${id}`),
        fetch(`/api/work-items/${id}/activity`),
        fetch(`/api/work-items/${id}/comments`),
      ]);
      if (!itemResponse.ok || !activityResponse.ok || !commentsResponse.ok) {
        throw new Error("Could not load this item.");
      }
      const { workItem, attachments } = await itemResponse.json();
      const { events } = await activityResponse.json();
      const { comments } = await commentsResponse.json();
      return { workItem, events, comments, attachments };
    },
    enabled: id !== null,
  });
}
