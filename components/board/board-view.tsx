"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Columns3, Download, FolderOpen, Inbox, Link2, ListFilter, Plus, Rows3, Search, SearchX } from "lucide-react";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { ItemDetailPanel } from "@/components/board/item-detail-panel";
import { KanbanBoard } from "@/components/board/kanban-board";
import { QuickAddItemDialog } from "@/components/board/quick-add-item-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, TypeBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { useBulkChangeStatus } from "@/lib/board/useBulkChangeStatus";
import { useChangeWorkItemStatus } from "@/lib/board/useChangeWorkItemStatus";
import { buildBoardQueryString, useWorkItemsBoard } from "@/lib/board/useWorkItemsBoard";
import type { BoardFilter } from "@/lib/workItems/schemas";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type Status = (typeof workItemStatusEnum.enumValues)[number];

type Project = { id: string; name: string; code: string };

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const TEXT_CONTROL_CLASSNAME =
  "h-9 rounded-lg border border-input bg-card px-2.5 text-sm shadow-xs outline-none transition-colors placeholder:text-muted-foreground hover:border-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/25";

// SPEC.md's owner board: "Kanban grouped by status with drag and drop, plus
// a dense list view toggle." Kanban is the default; List is the "dense"
// alternative for scanning many items at once without column chrome.
export function BoardView({ projects }: { projects: Project[] }) {
  const [filters, setFilters] = useState<BoardFilter>({});
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<Status>("in_progress");
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { data: items, isLoading, isError } = useWorkItemsBoard(filters);
  const changeStatus = useChangeWorkItemStatus();
  const bulkChangeStatus = useBulkChangeStatus();

  // SPEC.md's board shortcut set: "n new, / search, j/k navigate, Esc
  // close, 1 to 6 set status on the focused item." Single-key shortcuts are
  // ignored while typing in any input/select/textarea so they don't fire
  // while filtering or filling in the quick-add form.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (selectedItemId || quickAddOpen) return; // each dialog closes itself
        setFocusedItemId(null);
        return;
      }

      if (isEditableTarget(event.target)) return;

      if (event.key === "n") {
        event.preventDefault();
        setQuickAddOpen(true);
        return;
      }

      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((event.key === "j" || event.key === "k") && items && items.length > 0) {
        event.preventDefault();
        setFocusedItemId((current) => {
          const currentIndex = items.findIndex((item) => item.id === current);
          const nextIndex =
            event.key === "j" ? Math.min(currentIndex + 1, items.length - 1) : Math.max(currentIndex - 1, 0);
          return items[nextIndex]?.id ?? items[0].id;
        });
        return;
      }

      if (["1", "2", "3", "4", "5", "6"].includes(event.key) && focusedItemId) {
        event.preventDefault();
        const status = workItemStatusEnum.enumValues[Number(event.key) - 1];
        if (status) changeStatus.mutate({ id: focusedItemId, status });
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [items, focusedItemId, selectedItemId, quickAddOpen, changeStatus]);

  function toggleChecked(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleCheckAll() {
    if (!items) return;
    setCheckedIds((prev) => (prev.size === items.length ? new Set() : new Set(items.map((item) => item.id))));
  }

  function applyBulkStatus() {
    if (checkedIds.size === 0) return;
    bulkChangeStatus.mutate(
      { ids: Array.from(checkedIds), status: bulkStatus },
      { onSuccess: () => setCheckedIds(new Set()) },
    );
  }

  function setFilter<K extends keyof BoardFilter>(key: K, value: BoardFilter[K]) {
    setFilters((prev) => ({ ...prev, [key]: value || undefined }));
  }

  const hasFilters = Object.keys(filters).length > 0;

  function exportHref(format: "csv" | "md") {
    const query = buildBoardQueryString(filters);
    return `/api/work-items/export${query ? `${query}&format=${format}` : `?format=${format}`}`;
  }

  // No projects at all means no stages to show: an empty Kanban would be
  // scaffolding for something that cannot exist yet, and filters/exports have
  // nothing to act on. Once a project exists the board appears, even with zero
  // requests in it. Safe after every hook above — none run below this point.
  if (projects.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-2 border-dashed p-14 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
          <FolderOpen className="size-5" />
        </span>
        <p className="font-medium">No projects yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Create a project first. You&apos;ll get a share link to send your client, and everything
          they report shows up on this board.
        </p>
        <Link
          href="/projects"
          className={cn(buttonVariants({ size: "lg" }), "mt-2 h-10 px-5")}
        >
          <Plus className="size-4" />
          Create a project
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Primary row: search + the actions you reach for constantly. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchInputRef}
            aria-label="Search title and description"
            className={cn(TEXT_CONTROL_CLASSNAME, "w-full pl-8")}
            placeholder="Search requests…  (press /)"
            value={filters.search ?? ""}
            onChange={(event) => setFilter("search", event.target.value || undefined)}
          />
        </div>

        {/* Segmented view switcher */}
        <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5">
          <Button
            type="button"
            variant={view === "kanban" ? "default" : "ghost"}
            size="sm"
            onClick={() => setView("kanban")}
            className={cn(view !== "kanban" && "text-muted-foreground")}
          >
            <Columns3 className="size-3.5" />
            Kanban
          </Button>
          <Button
            type="button"
            variant={view === "list" ? "default" : "ghost"}
            size="sm"
            onClick={() => setView("list")}
            className={cn(view !== "list" && "text-muted-foreground")}
          >
            <Rows3 className="size-3.5" />
            List
          </Button>
        </div>

        <a
          href={exportHref("csv")}
          download
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <Download className="size-3.5" />
          CSV
        </a>
        <a
          href={exportHref("md")}
          download
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <Download className="size-3.5" />
          MD
        </a>
        <Button type="button" size="sm" onClick={() => setQuickAddOpen(true)}>
          <Plus className="size-3.5" />
          New
        </Button>
      </div>

      {/* Secondary row: the filters, visually subordinate to the search bar. */}
      <Card className="flex flex-wrap items-center gap-2 p-2.5">
        <span className="flex items-center gap-1.5 pr-1 pl-1 text-xs font-medium text-muted-foreground">
          <ListFilter className="size-3.5" />
          Filter
        </span>

        <Select
          aria-label="Filter by project"
          containerClassName="w-auto min-w-36"
          value={filters.projectId ?? ""}
          onChange={(event) => setFilter("projectId", event.target.value || undefined)}
        >
          <option value="">All projects</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by type"
          containerClassName="w-auto min-w-28"
          value={filters.type ?? ""}
          onChange={(event) => setFilter("type", (event.target.value || undefined) as BoardFilter["type"])}
        >
          <option value="">All types</option>
          {workItemTypeEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_TYPE_LABELS[value]}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by status"
          containerClassName="w-auto min-w-32"
          value={filters.status ?? ""}
          onChange={(event) => setFilter("status", (event.target.value || undefined) as BoardFilter["status"])}
        >
          <option value="">All statuses</option>
          {workItemStatusEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_STATUS_LABELS[value]}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by client impact"
          containerClassName="w-auto min-w-28"
          value={filters.clientImpact ?? ""}
          onChange={(event) => setFilter("clientImpact", (event.target.value || undefined) as BoardFilter["clientImpact"])}
        >
          <option value="">All impact</option>
          {clientImpactEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {CLIENT_IMPACT_LABELS[value]}
            </option>
          ))}
        </Select>

        <input
          aria-label="Filter by submitter"
          className={cn(TEXT_CONTROL_CLASSNAME, "w-36")}
          placeholder="Submitter"
          value={filters.submitter ?? ""}
          onChange={(event) => setFilter("submitter", event.target.value || undefined)}
        />

        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted">
          <Checkbox
            checked={filters.hasAttachments ?? false}
            onChange={(event) => setFilter("hasAttachments", event.target.checked || undefined)}
          />
          Has attachments
        </label>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-muted-foreground"
            onClick={() => setFilters({})}
          >
            Clear
          </Button>
        )}
      </Card>

      {isLoading && (
        <div className="flex gap-4 overflow-hidden" aria-label="Loading board">
          {Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="w-72 shrink-0 space-y-2 rounded-xl border border-border/70 bg-muted/35 p-2"
            >
              <div className="flex items-center gap-2 px-1 py-1">
                <Skeleton className="size-1.5 rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <Card className="border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Could not load the board.
        </Card>
      )}

      {/* An empty board still shows its four columns. Replacing the whole
          Kanban with a single card meant a brand-new project looked broken —
          the stages a request will move through are part of the answer to
          "what is this screen?", not something to reveal once data exists. */}
      {items && items.length === 0 && (
        <Card className="flex flex-wrap items-center gap-x-3 gap-y-2 border-dashed p-4">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
            {hasFilters ? <SearchX className="size-4" /> : <Inbox className="size-4" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">{hasFilters ? "No matches" : "No requests yet"}</p>
            <p className="text-sm text-muted-foreground">
              {hasFilters
                ? "No requests match these filters. Try widening them."
                : "Share a project's access link and everything your client reports lands here."}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {hasFilters ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setFilters({})}>
                Clear filters
              </Button>
            ) : (
              <>
                {/* A styled Link, not <Button render={<Link/>}> — that combination
                    strips link semantics (see the export links above). */}
                <Link
                  href="/projects"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  <Link2 className="size-3.5" />
                  Access links
                </Link>
                <Button type="button" size="sm" onClick={() => setQuickAddOpen(true)}>
                  <Plus className="size-3.5" />
                  Add one yourself
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      {items && view === "kanban" && (
        <KanbanBoard
          items={items}
          onStatusChange={(id, status) => changeStatus.mutate({ id, status })}
          onSelectItem={setSelectedItemId}
          focusedItemId={focusedItemId}
        />
      )}

      {items && items.length > 0 && view === "list" && (
        <div className="space-y-2">
          {/* SPEC.md: "Bulk select for status changes." Scoped to List view
              — the "dense" view is where triaging many rows at once makes
              sense; Kanban's drag-and-drop already handles the one-at-a-time
              case. */}
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
              checkedIds.size > 0
                ? "border-primary/30 bg-primary/5"
                : "border-border bg-muted/40",
            )}
          >
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <Checkbox
                checked={checkedIds.size > 0 && checkedIds.size === items.length}
                onChange={toggleCheckAll}
                aria-label="Select all items"
              />
              {checkedIds.size > 0 ? `${checkedIds.size} selected` : "Select all"}
            </label>
            {checkedIds.size > 0 && (
              <>
                <Select
                  aria-label="Bulk status"
                  containerClassName="w-auto min-w-36"
                  value={bulkStatus}
                  onChange={(event) => setBulkStatus(event.target.value as Status)}
                >
                  {workItemStatusEnum.enumValues.map((status) => (
                    <option key={status} value={status}>
                      {WORK_ITEM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
                <Button type="button" size="sm" onClick={applyBulkStatus} disabled={bulkChangeStatus.isPending}>
                  {bulkChangeStatus.isPending ? "Applying…" : "Apply"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setCheckedIds(new Set())}>
                  Clear
                </Button>
              </>
            )}
          </div>

          <Card className="overflow-hidden p-0">
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60",
                    checkedIds.has(item.id) && "bg-primary/5",
                    focusedItemId === item.id && "bg-muted ring-2 ring-inset ring-primary/30",
                  )}
                >
                  <Checkbox
                    checked={checkedIds.has(item.id)}
                    onChange={() => toggleChecked(item.id)}
                    aria-label={`Select "${item.title}"`}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-4 rounded text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium">{item.title}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[0.6875rem] text-muted-foreground">
                          {item.shortRef}
                        </span>
                        <TypeBadge
                          type={item.type as (typeof workItemTypeEnum.enumValues)[number]}
                          size="sm"
                        />
                        {item.submittedByName && (
                          <span className="truncate text-xs text-muted-foreground">
                            {item.submittedByName}
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusBadge
                      status={item.status as (typeof workItemStatusEnum.enumValues)[number]}
                      size="sm"
                      className="shrink-0"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {selectedItemId && <ItemDetailPanel itemId={selectedItemId} onClose={() => setSelectedItemId(null)} />}
      {quickAddOpen && (
        <QuickAddItemDialog
          projects={projects}
          defaultProjectId={filters.projectId}
          onClose={() => setQuickAddOpen(false)}
        />
      )}
    </div>
  );
}
