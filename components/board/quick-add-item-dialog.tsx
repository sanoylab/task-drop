"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { workItemTypeEnum } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type Project = { id: string; name: string; code: string };

type QuickAddItemDialogProps = {
  projects: Project[];
  defaultProjectId?: string;
  onClose: () => void;
};

// SPEC.md's board shortcut set: "n new." The owner's board otherwise only
// ever *reads* work items created by clients — this is the one place the
// owner logs something themselves (an internally-noticed bug, etc.), so it
// stays deliberately minimal: title, project, type. No description/impact/
// attachments — those are the client submit form's job, not this shortcut's.
export function QuickAddItemDialog({ projects, defaultProjectId, onClose }: QuickAddItemDialogProps) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(defaultProjectId ?? projects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<(typeof workItemTypeEnum.enumValues)[number]>("bug");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!title.trim() || !projectId) {
      setError("Pick a project and enter a title.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/work-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), type }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Could not create the item.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["work-items"] });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 p-4 backdrop-blur-[2px] duration-150 animate-in fade-in"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-label="New item"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-lg duration-200 animate-in zoom-in-95 slide-in-from-bottom-2"
      >
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">New item</h2>
          <p className="text-sm text-muted-foreground">
            Log something you noticed yourself — clients use their own form.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="quick-add-title">Title</Label>
          <Input
            id="quick-add-title"
            required
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Checkout page 404s on submit"
            className="h-9"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="quick-add-project">Project</Label>
            <Select
              id="quick-add-project"
              required
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="quick-add-type">Type</Label>
            <Select
              id="quick-add-type"
              value={type}
              onChange={(event) => setType(event.target.value as typeof type)}
            >
              {workItemTypeEnum.enumValues.map((value) => (
                <option key={value} value={value}>
                  {WORK_ITEM_TYPE_LABELS[value]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create item"}
          </Button>
        </div>
      </form>
    </div>
  );
}
