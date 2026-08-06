"use client";

import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect } from "react";
import { workItemStatusEnum } from "@/db/schema";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { CommentThread } from "@/components/client/comment-thread";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useChangeWorkItemStatus } from "@/lib/board/useChangeWorkItemStatus";
import { useWorkItemDetail } from "@/lib/board/useWorkItemDetail";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type ItemDetailPanelProps = {
  itemId: string;
  onClose: () => void;
};

// SPEC.md: "Item detail opens in a side panel, not a route change, so
// triage does not lose board context." A plain fixed-position overlay, not
// a route or a modal library. Esc closes it here as the panel's own
// baseline dismissal — P5.5 wires the rest of the global keyboard shortcut
// set (n, /, j/k, 1-6) on top of this same mechanism.
export function ItemDetailPanel({ itemId, onClose }: ItemDetailPanelProps) {
  const { data, isLoading, isError } = useWorkItemDetail(itemId);
  const changeStatus = useChangeWorkItemStatus();
  const queryClient = useQueryClient();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Item detail"
        className="h-full w-full max-w-md space-y-4 overflow-y-auto border-l border-border bg-background p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {data && <p className="text-sm text-muted-foreground">{data.workItem.shortRef}</p>}
            <h2 className="text-lg font-semibold">{data?.workItem.title ?? "Item detail"}</h2>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>

        {isLoading && (
          <div className="space-y-3" aria-label="Loading item">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        )}
        {isError && <p className="text-sm text-destructive">Could not load this item.</p>}

        {data && (
          <>
            <div className="space-y-2 text-sm">
              <label className="block">
                <span className="text-muted-foreground">Status</span>
                <select
                  value={data.workItem.status}
                  onChange={(event) =>
                    changeStatus.mutate({
                      id: data.workItem.id,
                      status: event.target.value as (typeof workItemStatusEnum.enumValues)[number],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {workItemStatusEnum.enumValues.map((status) => (
                    <option key={status} value={status}>
                      {WORK_ITEM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-muted-foreground">
                {WORK_ITEM_TYPE_LABELS[data.workItem.type as keyof typeof WORK_ITEM_TYPE_LABELS]} ·{" "}
                {CLIENT_IMPACT_LABELS[data.workItem.clientImpact as keyof typeof CLIENT_IMPACT_LABELS]} ·{" "}
                {data.workItem.submittedByName ?? "—"}
              </p>
            </div>

            {data.workItem.description && <p className="text-sm whitespace-pre-wrap">{data.workItem.description}</p>}

            {data.attachments.length > 0 && <AttachmentGallery attachments={data.attachments} />}

            {/* SPEC.md's P6.1 line: "Activity timeline interleaved with
                comments." Same CommentThread the client-facing item detail
                page uses (P4.6) — the owner has no route to
                router.refresh(), so onPosted invalidates this panel's own
                TanStack Query cache entry instead. */}
            <CommentThread
              projectId={data.workItem.projectId}
              workItemId={data.workItem.id}
              comments={data.comments}
              activityEvents={data.events}
              onPosted={() => queryClient.invalidateQueries({ queryKey: ["work-item-detail", itemId] })}
            />
          </>
        )}
      </div>
    </div>
  );
}
