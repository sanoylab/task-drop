"use client";

import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect } from "react";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { CommentThread } from "@/components/client/comment-thread";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ImpactBadge, StatusBadge, TypeBadge } from "@/components/ui/status-badge";
import { useChangeWorkItemStatus } from "@/lib/board/useChangeWorkItemStatus";
import { useWorkItemDetail } from "@/lib/board/useWorkItemDetail";
import { WORK_ITEM_STATUS_LABELS } from "@/lib/workItems/labels";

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
    <div
      className="fixed inset-0 z-40 flex justify-end bg-foreground/20 backdrop-blur-[2px] duration-200 animate-in fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Item detail"
        className="scrollbar-slim flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-border bg-background shadow-lg duration-300 animate-in slide-in-from-right"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-background/90 px-6 py-4 backdrop-blur-xl">
          <div className="min-w-0 space-y-1.5">
            {data && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-muted-foreground">
                  {data.workItem.shortRef}
                </span>
                <StatusBadge
                  status={data.workItem.status as (typeof workItemStatusEnum.enumValues)[number]}
                  size="sm"
                />
              </div>
            )}
            <h2 className="text-lg leading-snug font-semibold tracking-tight text-balance">
              {data?.workItem.title ?? "Item detail"}
            </h2>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-5 p-6">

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
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Status</span>
                <Select
                  value={data.workItem.status}
                  onChange={(event) =>
                    changeStatus.mutate({
                      id: data.workItem.id,
                      status: event.target.value as (typeof workItemStatusEnum.enumValues)[number],
                    })
                  }
                >
                  {workItemStatusEnum.enumValues.map((status) => (
                    <option key={status} value={status}>
                      {WORK_ITEM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                <TypeBadge
                  type={data.workItem.type as (typeof workItemTypeEnum.enumValues)[number]}
                  size="sm"
                />
                <ImpactBadge
                  impact={data.workItem.clientImpact as (typeof clientImpactEnum.enumValues)[number]}
                  size="sm"
                />
              </div>

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
                <dt className="text-muted-foreground">Reported by</dt>
                <dd className="truncate font-medium">{data.workItem.submittedByName ?? "—"}</dd>
              </dl>
            </div>

            {data.workItem.description && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Description</p>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">
                  {data.workItem.description}
                </p>
              </div>
            )}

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
    </div>
  );
}
