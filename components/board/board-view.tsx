"use client";

import { useEffect, useRef, useState } from "react";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { ItemDetailPanel } from "@/components/board/item-detail-panel";
import { KanbanBoard } from "@/components/board/kanban-board";
import { QuickAddItemDialog } from "@/components/board/quick-add-item-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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

const CONTROL_CLASSNAME =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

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

  function exportHref(format: "csv" | "md") {
    const query = buildBoardQueryString(filters);
    return `/api/work-items/export${query ? `${query}&format=${format}` : `?format=${format}`}`;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by project"
          className={CONTROL_CLASSNAME}
          value={filters.projectId ?? ""}
          onChange={(event) => setFilter("projectId", event.target.value || undefined)}
        >
          <option value="">All projects</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by type"
          className={CONTROL_CLASSNAME}
          value={filters.type ?? ""}
          onChange={(event) => setFilter("type", (event.target.value || undefined) as BoardFilter["type"])}
        >
          <option value="">All types</option>
          {workItemTypeEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_TYPE_LABELS[value]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          className={CONTROL_CLASSNAME}
          value={filters.status ?? ""}
          onChange={(event) => setFilter("status", (event.target.value || undefined) as BoardFilter["status"])}
        >
          <option value="">All statuses</option>
          {workItemStatusEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {WORK_ITEM_STATUS_LABELS[value]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by client impact"
          className={CONTROL_CLASSNAME}
          value={filters.clientImpact ?? ""}
          onChange={(event) => setFilter("clientImpact", (event.target.value || undefined) as BoardFilter["clientImpact"])}
        >
          <option value="">All impact</option>
          {clientImpactEnum.enumValues.map((value) => (
            <option key={value} value={value}>
              {CLIENT_IMPACT_LABELS[value]}
            </option>
          ))}
        </select>

        <input
          aria-label="Filter by submitter"
          className={CONTROL_CLASSNAME}
          placeholder="Submitter"
          value={filters.submitter ?? ""}
          onChange={(event) => setFilter("submitter", event.target.value || undefined)}
        />

        <input
          ref={searchInputRef}
          aria-label="Search title and description"
          className={CONTROL_CLASSNAME}
          placeholder="Search"
          value={filters.search ?? ""}
          onChange={(event) => setFilter("search", event.target.value || undefined)}
        />

        <label className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={filters.hasAttachments ?? false}
            onChange={(event) => setFilter("hasAttachments", event.target.checked || undefined)}
          />
          Has attachments
        </label>

        <div className="ml-auto flex gap-1">
          <Button type="button" size="sm" onClick={() => setQuickAddOpen(true)}>
            New
          </Button>
          <Button variant="outline" size="sm" render={<a href={exportHref("csv")} download />}>
            Export CSV
          </Button>
          <Button variant="outline" size="sm" render={<a href={exportHref("md")} download />}>
            Export MD
          </Button>
          <Button
            type="button"
            variant={view === "kanban" ? "default" : "outline"}
            size="sm"
            onClick={() => setView("kanban")}
          >
            Kanban
          </Button>
          <Button type="button" variant={view === "list" ? "default" : "outline"} size="sm" onClick={() => setView("list")}>
            List
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex gap-4" aria-label="Loading board">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="w-64 shrink-0 space-y-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      )}
      {isError && <p className="text-sm text-destructive">Could not load the board.</p>}
      {items && items.length === 0 && (
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>No items match these filters.</p>
          {Object.keys(filters).length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setFilters({})}>
              Clear filters
            </Button>
          )}
        </div>
      )}

      {items && items.length > 0 && view === "kanban" && (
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
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={checkedIds.size > 0 && checkedIds.size === items.length}
                onChange={toggleCheckAll}
                aria-label="Select all items"
              />
              {checkedIds.size > 0 ? `${checkedIds.size} selected` : "Select all"}
            </label>
            {checkedIds.size > 0 && (
              <>
                <select
                  aria-label="Bulk status"
                  className={CONTROL_CLASSNAME}
                  value={bulkStatus}
                  onChange={(event) => setBulkStatus(event.target.value as Status)}
                >
                  {workItemStatusEnum.enumValues.map((status) => (
                    <option key={status} value={status}>
                      {WORK_ITEM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
                <Button type="button" size="sm" onClick={applyBulkStatus} disabled={bulkChangeStatus.isPending}>
                  {bulkChangeStatus.isPending ? "Applying…" : "Apply"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setCheckedIds(new Set())}>
                  Clear
                </Button>
              </>
            )}
          </div>

          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "flex items-center gap-3 p-4 hover:bg-muted",
                  focusedItemId === item.id && "bg-muted ring-2 ring-inset ring-ring",
                )}
              >
                <input
                  type="checkbox"
                  checked={checkedIds.has(item.id)}
                  onChange={() => toggleChecked(item.id)}
                  aria-label={`Select "${item.title}"`}
                />
                <button
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className="flex flex-1 items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div>
                    <p className="font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.shortRef} · {WORK_ITEM_TYPE_LABELS[item.type as keyof typeof WORK_ITEM_TYPE_LABELS]} ·{" "}
                      {item.submittedByName ?? "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">
                    {WORK_ITEM_STATUS_LABELS[item.status as keyof typeof WORK_ITEM_STATUS_LABELS]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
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
