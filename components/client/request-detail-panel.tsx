"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, MessageCircleQuestion, X } from "lucide-react";
import Link from "next/link";

import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { CommentThread } from "@/components/client/comment-thread";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ImpactBadge, StatusBadge, TypeBadge } from "@/components/ui/status-badge";
import { formatRelativeTime } from "@/lib/format/relative-time";
import type { TimelineActivityEvent, TimelineComment } from "@/lib/workItems/timeline";

type DetailWorkItem = {
  id: string;
  projectId: string;
  shortRef: string;
  title: string;
  description: string | null;
  status: string;
  type: string;
  clientImpact: string;
  createdAt: string;
  updatedAt: string;
};

type Attachment = React.ComponentProps<typeof AttachmentGallery>["attachments"][number];

type Detail = {
  workItem: DetailWorkItem;
  attachments: Attachment[];
  comments: TimelineComment[];
  events: TimelineActivityEvent[];
};

// The same side-panel pattern as the owner board: open a request without losing
// your place in the list. Plain fetch rather than TanStack Query — the client
// pages have no QueryProvider (that lives in the owner layout), and one panel
// does not justify adding one.
export function RequestDetailPanel({
  itemId,
  token,
  onClose,
}: {
  itemId: string;
  token: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [item, comments, events] = await Promise.all([
        fetch(`/api/work-items/${itemId}`),
        fetch(`/api/work-items/${itemId}/comments`),
        fetch(`/api/work-items/${itemId}/activity`),
      ]);
      if (!item.ok || !comments.ok || !events.ok) throw new Error("failed");
      const itemBody = await item.json();
      setDetail({
        workItem: itemBody.workItem,
        attachments: itemBody.attachments ?? [],
        comments: (await comments.json()).comments,
        events: (await events.json()).events,
      });
    } catch {
      setError(true);
    }
  }, [itemId]);

  // Refetch whenever a different row is opened, so switching requests without
  // closing the panel doesn't show the previous one's content.
  useEffect(() => {
    setDetail(null);
    void load();
  }, [load]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    // The page behind the panel must not scroll while it is open.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const item = detail?.workItem;
  const needsYou = item?.status === "needs_info";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/20 backdrop-blur-[2px] duration-200 animate-in fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item ? `${item.shortRef} — ${item.title}` : "Request detail"}
        onClick={(event) => event.stopPropagation()}
        className="scrollbar-slim flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-background text-base shadow-lg duration-300 animate-in slide-in-from-right"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-background/90 px-6 py-4 backdrop-blur-xl">
          <div className="min-w-0 space-y-2">
            {item ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{item.shortRef}</span>
                  <StatusBadge status={item.status as never} size="sm" />
                  <TypeBadge type={item.type as never} size="sm" />
                </div>
                <h2 className="title-face text-2xl text-balance">{item.title}</h2>
              </>
            ) : (
              <Skeleton className="h-7 w-56" />
            )}
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-5 p-6">
          {error && (
            <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Couldn&apos;t load this request. Close the panel and try again.
            </p>
          )}

          {!detail && !error && (
            <div className="space-y-3" aria-label="Loading request">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          )}

          {detail && item && (
            <>
              {needsYou && (
                <div className="flex items-start gap-3 rounded-xl border border-status-info/30 bg-status-info/[0.08] p-4">
                  <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-status-info" />
                  <div>
                    <p className="font-medium text-status-info">We need a bit more from you</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      Answer below and we&apos;ll carry on straight away.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <ImpactBadge impact={item.clientImpact as never} size="sm" />
                <span>Reported {formatRelativeTime(item.createdAt)}</span>
                <span>Updated {formatRelativeTime(item.updatedAt)}</span>
              </div>

              {item.description && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Description</p>
                  <p className="leading-relaxed whitespace-pre-wrap">{item.description}</p>
                </div>
              )}

              {detail.attachments.length > 0 && (
                <AttachmentGallery attachments={detail.attachments} />
              )}

              <CommentThread
                projectId={item.projectId}
                workItemId={item.id}
                comments={detail.comments}
                activityEvents={detail.events}
                // No router.refresh() here: this panel owns its own data, so a
                // posted comment reloads the panel rather than the whole page.
                onPosted={() => void load()}
              />

              {/* A shareable address for the request, for anyone who wants to
                  bookmark it or send it on. The standalone page still exists. */}
              <div className="border-t border-border pt-4">
                <Link
                  href={`/p/${token}/items/${item.id}`}
                  className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ExternalLink className="size-3.5" />
                  Open as a full page
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
