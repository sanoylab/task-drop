"use client";

import { Toast } from "@base-ui/react/toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { workItemStatusEnum } from "@/db/schema";
import type { BoardWorkItem } from "./useWorkItemsBoard";

type Status = (typeof workItemStatusEnum.enumValues)[number];

async function postStatus(id: string, status: Status) {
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
}

// SPEC.md: "optimistic status updates, toast-with-undo on failure." There's
// nothing successful to literally "undo" once the request has already
// failed — what gets undone is the optimistic change itself, rolled back
// automatically here, while the toast's action retries the same change
// rather than offering a no-op "undo" button. Reasoning recorded in
// docs/decisions.md.
export function useChangeWorkItemStatus() {
  const queryClient = useQueryClient();
  // Only exported as a value off the `Toast` namespace object — see
  // components/toaster.tsx's comment on why importing it by name resolves
  // to a type instead.
  const toastManager = Toast.useToastManager();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) => postStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["work-items"] });
      const previous = queryClient.getQueriesData<BoardWorkItem[]>({ queryKey: ["work-items"] });

      queryClient.setQueriesData<BoardWorkItem[]>({ queryKey: ["work-items"] }, (items) =>
        items?.map((item) => (item.id === id ? { ...item, status } : item)),
      );

      return { previous };
    },
    onError: (error: Error, variables, context) => {
      context?.previous.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      toastManager.add({
        title: "Couldn't update status",
        description: error.message,
        actionProps: {
          children: "Retry",
          onClick: () => {
            postStatus(variables.id, variables.status)
              .then(() => queryClient.invalidateQueries({ queryKey: ["work-items"] }))
              .catch(() => {});
          },
        },
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["work-items"] });
    },
  });
}
