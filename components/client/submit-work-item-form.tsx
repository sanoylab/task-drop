"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { FileAttachmentZone } from "@/components/attachments/file-attachment-zone";
import { PasteCaptureZone } from "@/components/attachments/paste-capture-zone";
import { VoiceRecorder } from "@/components/attachments/voice-recorder";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { clientImpactEnum, workItemTypeEnum } from "@/db/schema";
import { captureEnvironmentSnapshot } from "@/lib/client/environment";
import { useClientIdentity } from "@/lib/client/use-client-identity";
import { cn } from "@/lib/utils";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type SubmitWorkItemFormProps = {
  projectId: string;
  token: string;
};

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
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-lg p-8 text-center">
          <div className="flex flex-col items-center gap-3">
            <span
              aria-hidden
              className="grid size-14 place-items-center rounded-full bg-status-done/12 text-status-done"
            >
              <CheckCircle2 className="size-7" />
            </span>
            <h1 className="title-face text-3xl">Thanks — you&apos;re all set</h1>
            <p className="text-muted-foreground">
              Your request{" "}
              <span className="font-mono font-medium text-foreground">{confirmation.shortRef}</span>{" "}
              has been submitted. You can add more screenshots or comments to it any time.
            </p>
          </div>
          <Link
            href={`/p/${token}`}
            className={cn(buttonVariants({ size: "lg" }), "mt-6 h-11 w-full text-base")}
          >
            Back to my requests
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-6 p-6 py-10 text-base sm:p-8">
      <div className="space-y-2">
        <Link
          href={`/p/${token}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back
        </Link>
        <h1 className="title-face text-4xl">Report something</h1>
        <p className="text-muted-foreground">
          A short title is enough to start. Screenshots help a lot — you can paste one straight into
          this form.
        </p>
      </div>

      <Card className="space-y-5 p-5 sm:p-6">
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
              className="h-11 text-base"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description" className="text-base">
              Description
              <span className="ml-1 text-sm font-normal text-muted-foreground">(optional)</span>
            </Label>
            <textarea
              id="description"
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-lg border border-input bg-card px-3 py-2.5 text-base shadow-xs transition-colors outline-none placeholder:text-muted-foreground hover:border-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/25"
              placeholder="What happened? What did you expect instead?"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="type" className="text-base">
                Type
              </Label>
              <Select
                id="type"
                value={type}
                onChange={(event) => setType(event.target.value as typeof type)}
                className="h-11 text-base"
              >
                {workItemTypeEnum.enumValues.map((value) => (
                  <option key={value} value={value}>
                    {WORK_ITEM_TYPE_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="impact" className="text-base">
                Impact
              </Label>
              <Select
                id="impact"
                value={clientImpact}
                onChange={(event) => setClientImpact(event.target.value as typeof clientImpact)}
                className="h-11 text-base"
              >
                {clientImpactEnum.enumValues.map((value) => (
                  <option key={value} value={value}>
                    {CLIENT_IMPACT_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </PasteCaptureZone>
      </Card>

      <div className="space-y-4">
        <VoiceRecorder projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
        <FileAttachmentZone projectId={projectId} onAttached={addAttachment} onRemoved={removeAttachment} />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-destructive"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" className="h-11 px-6 text-base" disabled={submitting}>
          {submitting ? "Submitting…" : "Submit request"}
        </Button>
        <Link
          href={`/p/${token}`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "lg" }),
            "h-11 text-base text-muted-foreground",
          )}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
