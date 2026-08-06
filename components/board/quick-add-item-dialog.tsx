"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { workItemTypeEnum } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20" onClick={onClose}>
      <form
        role="dialog"
        aria-label="New item"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-3 rounded-lg border border-border bg-background p-6 shadow-lg"
      >
        <h2 className="text-lg font-semibold">New item</h2>

        <div className="space-y-2">
          <Label htmlFor="quick-add-project">Project</Label>
          <select
            id="quick-add-project"
            required
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="quick-add-title">Title</Label>
          <Input
            id="quick-add-title"
            required
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="quick-add-type">Type</Label>
          <select
            id="quick-add-type"
            value={type}
            onChange={(event) => setType(event.target.value as typeof type)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {workItemTypeEnum.enumValues.map((value) => (
              <option key={value} value={value}>
                {WORK_ITEM_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
