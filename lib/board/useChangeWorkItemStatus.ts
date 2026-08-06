"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { workItemStatusEnum } from "@/db/schema";

type Status = (typeof workItemStatusEnum.enumValues)[number];

// Non-optimistic for now — P5.3 adds optimistic status updates plus a
// toast-with-undo on failure, per PLAN.md's split. This just mutates and
// invalidates every `work-items` query (all filter variants) so the board
// reflects the change on its next poll/refetch regardless of which filtered
// view is currently mounted.
export function useChangeWorkItemStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const response = await fetch(`/api/work-items/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "Could not update status.");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-items"] });
    },
  });
}
