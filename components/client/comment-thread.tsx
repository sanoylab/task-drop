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

type AttachmentSummary = {
  id: string;
  kind: "image" | "audio" | "file";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  transcriptStatus: string;
  transcriptText: string | null;
};

type CommentSummary = {
  id: string;
  authorName: string;
  authorType: "owner" | "client";
  body: string;
  createdAt: Date;
  attachments: AttachmentSummary[];
};

type CommentThreadProps = {
  projectId: string;
  workItemId: string;
  comments: CommentSummary[];
};

// SPEC.md: "Threaded comments on every item, with the same paste and voice
// capture as the submit form." Posts to the new
// /api/work-items/[id]/comments route (P4.6); on success just
// router.refresh()es rather than reconciling attachment data locally — the
// server-rendered parent page already resolves comment attachments, so a
// refetch is simpler than duplicating that here.
export function CommentThread({ projectId, workItemId, comments }: CommentThreadProps) {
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
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4 text-base">
      <h2 className="text-xl font-semibold">Comments</h2>

      {comments.length === 0 ? (
        <p className="text-muted-foreground">No comments yet.</p>
      ) : (
        <ul className="space-y-4">
          {comments.map((comment) => (
            <li key={comment.id} className="space-y-2 rounded-lg border border-border p-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">{comment.authorName}</span>
                <span className="text-sm text-muted-foreground">{new Date(comment.createdAt).toLocaleString()}</span>
              </div>
              <p className="whitespace-pre-wrap">{comment.body}</p>
              {comment.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {comment.attachments.map((attachment) => (
                    <AttachmentView key={attachment.id} attachment={attachment} />
                  ))}
                </div>
              )}
            </li>
          ))}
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
