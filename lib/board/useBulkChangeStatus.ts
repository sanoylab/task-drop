"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { workItemStatusEnum } from "@/db/schema";

type Status = (typeof workItemStatusEnum.enumValues)[number];

// No batch API endpoint — this is an occasional owner action, not a
// high-frequency path, so looping the existing single-item status route
// (Promise.allSettled, so one failure doesn't abort the rest) is simpler
// than adding new API surface for it. Non-optimistic, unlike P5.3's
// single-item change: reconciling an optimistic bulk update against a
// partial-failure result is more complexity than this warrants — the UI
// just waits for the real outcome and reports how many succeeded.
export function useBulkChangeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: Status }) => {
      const results = await Promise.allSettled(
        ids.map((id) =>
          fetch(`/api/work-items/${id}/status`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
          }).then((response) => {
            if (!response.ok) throw new Error(id);
          }),
        ),
      );
      const failed = results.filter((result) => result.status === "rejected").length;
      return { total: ids.length, failed };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["work-items"] });
    },
  });
}
