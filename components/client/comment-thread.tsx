"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { FileAttachmentZone } from "@/components/attachments/file-attachment-zone";
import { PasteCaptureZone } from "@/components/attachments/paste-capture-zone";
import { VoiceRecorder } from "@/components/attachments/voice-recorder";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useClientIdentity } from "@/lib/client/use-client-identity";
import { buildInterleavedTimeline, type TimelineActivityEvent, type TimelineComment } from "@/lib/workItems/timeline";

type CommentThreadProps = {
  projectId: string;
  workItemId: string;
  comments: TimelineComment[];
  // SPEC.md's P6.1 line: "Activity timeline interleaved with comments."
  // Optional and defaults to none so this component still works for a
  // plain comment-only thread if a caller has no activity data to hand it.
  activityEvents?: TimelineActivityEvent[];
  // The client-facing item detail page is a server-rendered page, so its
  // default (router.refresh()) re-runs the page's own data fetching. The
  // owner's side panel (P5.3) has no route to refresh — it fetches via
  // TanStack Query — so it passes its own onPosted that invalidates that
  // query instead.
  onPosted?: () => void;
};

// SPEC.md: "Threaded comments on every item, with the same paste and voice
// capture as the submit form." Posts to /api/work-items/[id]/comments
// (P4.6), reachable by both roles via requireProjectAccess.
export function CommentThread({ projectId, workItemId, comments, activityEvents = [], onPosted }: CommentThreadProps) {
  const router = useRouter();
  const { identity } = useClientIdentity();
  const [body, setBody] = useState("");
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function addAttachment(attachment: { id: string }) {
    setAttachmentIds((prev) => [...prev, attachment.id]);
  }

  function removeAttachment(id: string) {
    setAttachmentIds((prev) => prev.filter((existing) => existing !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!body.trim()) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/work-items/${workItemId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: body.trim(), authorName: identity?.name, attachmentIds }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Something went wrong. Try again.");
        return;
      }
      setBody("");
      setAttachmentIds([]);
      if (onPosted) onPosted();
      else router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  const timeline = buildInterleavedTimeline(comments, activityEvents);

  return (
    <div className="space-y-4 text-base">
      <h2 className="text-lg font-semibold tracking-tight">Comments &amp; activity</h2>

      {timeline.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <ul className="space-y-3">
          {timeline.map((entry) =>
            entry.kind === "activity" ? (
              // Activity is context, not conversation — kept deliberately
              // quiet so real comments stay the thing you actually read.
              <li
                key={`activity-${entry.id}`}
                className="flex items-center gap-2.5 px-1 text-sm text-muted-foreground"
              >
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-border" />
                <p className="min-w-0 flex-1">{entry.description}</p>
                <time className="shrink-0 text-xs">
                  {new Date(entry.createdAt).toLocaleDateString()}
                </time>
              </li>
            ) : (
              <li
                key={`comment-${entry.id}`}
                className="surface-highlight space-y-2.5 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
                  >
                    {(entry.authorName ?? "?").trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{entry.authorName}</span>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleString()}
                  </time>
                </div>
                <p className="leading-relaxed whitespace-pre-wrap">{entry.body}</p>
                {entry.attachments.length > 0 && <AttachmentGallery attachments={entry.attachments} />}
              </li>
            ),
          )}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
        <PasteCaptureZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment}>
          <Label htmlFor="comment-body" className="text-base">
            Add a comment
          </Label>
          <textarea
            id="comment-body"
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className="w-full rounded-lg border border-input bg-card px-3 py-2.5 text-base shadow-xs transition-colors outline-none placeholder:text-muted-foreground hover:border-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/25"
            placeholder="Add an update or answer a question…"
          />
        </PasteCaptureZone>
        <VoiceRecorder projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
        <FileAttachmentZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="h-10" disabled={submitting}>
          {submitting ? "Posting…" : "Post comment"}
        </Button>
      </form>
    </div>
  );
}
