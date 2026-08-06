"use client";

import { useQuery } from "@tanstack/react-query";
import type { BoardWorkItem } from "./useWorkItemsBoard";

export type ActivityEventDto = {
  id: string;
  type: string;
  actor: string;
  fromValue: string | null;
  toValue: string | null;
  createdAt: string;
};

export function useWorkItemDetail(id: string | null) {
  return useQuery({
    queryKey: ["work-item-detail", id],
    queryFn: async (): Promise<{ workItem: BoardWorkItem; events: ActivityEventDto[] }> => {
      const [itemResponse, activityResponse] = await Promise.all([
        fetch(`/api/work-items/${id}`),
        fetch(`/api/work-items/${id}/activity`),
      ]);
      if (!itemResponse.ok || !activityResponse.ok) throw new Error("Could not load this item.");
      const { workItem } = await itemResponse.json();
      const { events } = await activityResponse.json();
      return { workItem, events };
    },
    enabled: id !== null,
  });
}
