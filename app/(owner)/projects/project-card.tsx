"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Toast } from "@base-ui/react/toast";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Link2,
  MoreHorizontal,
  PencilLine,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from "@/components/ui/menu";

export type ProjectCardProject = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  archivedAt: Date | string | null;
};

type Impact = { workItems: number; accessLinks: number };

// One component rather than a separate menu and name field: "Rename" in the
// menu has to put the title into edit mode, so both need the same piece of
// state. Delete is a soft delete server-side (CLAUDE.md forbids hard deletes),
// which is what makes the ten-second undo real rather than cosmetic.
export function ProjectCard({ project }: { project: ProjectCardProject }) {
  const router = useRouter();
  // Only exported as a value off the Toast namespace object — see
  // components/toaster.tsx.
  const toastManager = Toast.useToastManager();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isArchived = Boolean(project.archivedAt);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("A project needs a name.");
      return;
    }
    if (trimmed === project.name) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!response.ok) {
        setError("Could not rename this project.");
        return;
      }
      setEditing(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive() {
    setBusy(true);
    try {
      await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: !isArchived }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function openConfirm() {
    setConfirmOpen(true);
    setTyped("");
    setError(null);
    setImpact(null);
    // State the consequences instead of asking "are you sure?" with nothing
    // to go on.
    const response = await fetch(`/api/projects/${project.id}`);
    if (response.ok) {
      const data = await response.json();
      setImpact(data.impact as Impact);
    }
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typed.trim() !== project.name) {
      setError("The name doesn't match yet.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
      if (!response.ok) {
        setError("Could not delete this project. Try again.");
        return;
      }
      setConfirmOpen(false);
      // The toast has to be raised through the manager in the owner layout,
      // not rendered by this component: router.refresh() drops the deleted
      // project from the list, unmounting this card and any toast inside it.
      toastManager.add({
        title: `Deleted “${project.name}”`,
        description: "Nothing is erased — restore it if this was a mistake.",
        timeout: 10_000,
        actionProps: {
          children: "Undo",
          onClick: () => {
            fetch(`/api/projects/${project.id}/restore`, { method: "POST" })
              .then(() => router.refresh())
              .catch(() => {});
          },
        },
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card
        className={`group relative flex flex-col gap-3 p-5 transition-all hover:border-primary/30 hover:shadow-md ${
          isArchived ? "opacity-70" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            {editing ? (
              <form onSubmit={saveName} className="relative z-10 space-y-2">
                <Input
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setName(project.name);
                      setEditing(false);
                    }
                  }}
                  className="h-9"
                  // Distinct from the create form's "Project name" field,
                  // which is on the same page — two controls sharing one
                  // accessible name is ambiguous for screen readers.
                  aria-label={`New name for ${project.name}`}
                />
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? "Saving…" : "Save"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setName(project.name);
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  The share link keeps working — clients see the new name immediately.
                </p>
              </form>
            ) : (
              <h2 className="title-face truncate text-xl">{project.name}</h2>
            )}

            {!editing && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="neutral" size="sm" className="font-mono tracking-tight">
                  {project.code}
                </Badge>
                {isArchived && (
                  <Badge variant="outline" size="sm">
                    Archived
                  </Badge>
                )}
              </div>
            )}
          </div>

          <MenuRoot>
            <MenuTrigger
              aria-label={`Actions for ${project.name}`}
              className="relative z-10 grid size-8 shrink-0 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none data-[popup-open]:border-border data-[popup-open]:bg-muted"
            >
              <MoreHorizontal className="size-4" />
            </MenuTrigger>
            <MenuContent>
              <MenuItem
                onClick={() => {
                  setName(project.name);
                  setEditing(true);
                }}
              >
                <PencilLine />
                Rename
              </MenuItem>
              <MenuItem onClick={toggleArchive} disabled={busy}>
                {isArchived ? <ArchiveRestore /> : <Archive />}
                {isArchived ? "Unarchive" : "Archive"}
              </MenuItem>
              <MenuSeparator />
              <MenuItem destructive onClick={openConfirm}>
                <Trash2 />
                Delete…
              </MenuItem>
            </MenuContent>
          </MenuRoot>
        </div>

        {project.description && !editing && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{project.description}</p>
        )}

        {!editing && (
          <Link
            href={`/projects/${project.id}/access-links`}
            className="mt-auto inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary after:absolute after:inset-0 after:content-['']"
          >
            <Link2 className="size-3.5" />
            Access links
            <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        )}
      </Card>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[2px] duration-150 animate-in fade-in"
          onClick={() => setConfirmOpen(false)}
        >
          <form
            role="dialog"
            aria-label={`Delete ${project.name}`}
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleDelete}
            className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-left shadow-lg duration-200 animate-in zoom-in-95"
          >
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold tracking-tight">Delete “{project.name}”?</h2>
              <p className="text-sm text-muted-foreground">
                {impact === null ? (
                  "Checking what this affects…"
                ) : (
                  <>
                    {impact.accessLinks > 0 ? (
                      <>
                        <b className="font-medium text-foreground">
                          {impact.accessLinks} share {impact.accessLinks === 1 ? "link" : "links"}
                        </b>{" "}
                        will stop working immediately, and{" "}
                      </>
                    ) : (
                      "No share links are active, and "
                    )}
                    <b className="font-medium text-foreground">
                      {impact.workItems} {impact.workItems === 1 ? "request" : "requests"}
                    </b>{" "}
                    will be hidden. Nothing is erased — you can undo for ten seconds.
                  </>
                )}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`confirm-${project.id}`}>
                Type <span className="font-mono text-xs text-foreground">{project.name}</span> to
                confirm
              </Label>
              <Input
                id={`confirm-${project.id}`}
                autoFocus
                autoComplete="off"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className="h-9"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={busy || typed.trim() !== project.name}
              >
                {busy ? "Deleting…" : "Delete project"}
              </Button>
            </div>
          </form>
        </div>
      )}

    </>
  );
}
