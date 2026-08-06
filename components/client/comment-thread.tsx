"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AttachmentView } from "@/components/client/attachment-view";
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
      <h2 className="text-xl font-semibold">Comments</h2>

      {timeline.length === 0 ? (
        <p className="text-muted-foreground">No activity yet.</p>
      ) : (
        <ul className="space-y-4">
          {timeline.map((entry) =>
            entry.kind === "activity" ? (
              <li key={`activity-${entry.id}`} className="border-l-2 border-border pl-3 text-sm text-muted-foreground">
                <p>{entry.description}</p>
                <p className="text-xs">{new Date(entry.createdAt).toLocaleString()}</p>
              </li>
            ) : (
              <li key={`comment-${entry.id}`} className="space-y-2 rounded-lg border border-border p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{entry.authorName}</span>
                  <span className="text-sm text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</span>
                </div>
                <p className="whitespace-pre-wrap">{entry.body}</p>
                {entry.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {entry.attachments.map((attachment) => (
                      <AttachmentView key={attachment.id} attachment={attachment} />
                    ))}
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <PasteCaptureZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment}>
          <Label htmlFor="comment-body" className="text-base">
            Add a comment
          </Label>
          <textarea
            id="comment-body"
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            placeholder="Add an update or answer a question…"
          />
        </PasteCaptureZone>
        <VoiceRecorder projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
        <FileAttachmentZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? "Posting…" : "Post comment"}
        </Button>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
