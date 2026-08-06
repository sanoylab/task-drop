"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FileAttachmentZone } from "@/components/attachments/file-attachment-zone";
import { PasteCaptureZone } from "@/components/attachments/paste-capture-zone";
import { VoiceRecorder } from "@/components/attachments/voice-recorder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientImpactEnum, workItemTypeEnum } from "@/db/schema";
import { captureEnvironmentSnapshot } from "@/lib/client/environment";
import { useClientIdentity } from "@/lib/client/use-client-identity";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type SubmitWorkItemFormProps = {
  projectId: string;
  token: string;
};

const SELECT_CLASSNAME =
  "h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

// SPEC.md: "The submit form is short: Title, Description, Type, Impact,
// attachments. Nothing else." Title/description/type/impact are wrapped
// inside PasteCaptureZone so "Paste a screenshot anywhere in this form"
// (SPEC.md) is literally true for the whole top of the form; voice memo and
// generic file capture sit below since paste itself is images-only.
export function SubmitWorkItemForm({ projectId, token }: SubmitWorkItemFormProps) {
  const { identity } = useClientIdentity();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<(typeof workItemTypeEnum.enumValues)[number]>("bug");
  const [clientImpact, setClientImpact] = useState<(typeof clientImpactEnum.enumValues)[number]>("annoying");
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{ shortRef: string } | null>(null);

  function addAttachment(attachment: { id: string }) {
    setAttachmentIds((prev) => [...prev, attachment.id]);
  }

  function removeAttachment(id: string) {
    setAttachmentIds((prev) => prev.filter((existing) => existing !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Please describe what's going on in the title.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/work-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          type,
          clientImpact,
          submittedByName: identity?.name,
          submittedByEmail: identity?.email,
          environment: captureEnvironmentSnapshot(),
          attachmentIds,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Something went wrong. Try again.");
        return;
      }
      const data = await response.json();
      setConfirmation({ shortRef: data.workItem.shortRef });
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-8 text-base">
        <h1 className="text-2xl font-semibold">Thanks — you&apos;re all set</h1>
        <p className="text-muted-foreground">
          Your report <span className="font-mono font-medium text-foreground">{confirmation.shortRef}</span> has
          been submitted. You can add more screenshots or comments to it later from the item list.
        </p>
        <Button size="lg" render={<Link href={`/p/${token}`} />}>
          Back to the list
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-6 p-8 text-base">
      <div>
        <h1 className="text-2xl font-semibold">Report something</h1>
      </div>

      <PasteCaptureZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment}>
        <div className="space-y-2">
          <Label htmlFor="title" className="text-base">
            Title
          </Label>
          <Input
            id="title"
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="The login button does nothing"
            className="h-10 text-base"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description" className="text-base">
            Description
          </Label>
          <textarea
            id="description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            placeholder="What happened? What did you expect instead?"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="type" className="text-base">
              Type
            </Label>
            <select
              id="type"
              value={type}
              onChange={(event) => setType(event.target.value as typeof type)}
              className={SELECT_CLASSNAME}
            >
              {workItemTypeEnum.enumValues.map((value) => (
                <option key={value} value={value}>
                  {WORK_ITEM_TYPE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="impact" className="text-base">
              Impact
            </Label>
            <select
              id="impact"
              value={clientImpact}
              onChange={(event) => setClientImpact(event.target.value as typeof clientImpact)}
              className={SELECT_CLASSNAME}
            >
              {clientImpactEnum.enumValues.map((value) => (
                <option key={value} value={value}>
                  {CLIENT_IMPACT_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </PasteCaptureZone>

      <VoiceRecorder projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
      <FileAttachmentZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />

      <Button type="submit" size="lg" disabled={submitting}>
        {submitting ? "Submitting…" : "Submit"}
      </Button>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
