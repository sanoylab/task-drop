"use client";

import { useState } from "react";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { ItemDetailPanel } from "@/components/board/item-detail-panel";
import { KanbanBoard } from "@/components/board/kanban-board";
import { Button } from "@/components/ui/button";
import { useBulkChangeStatus } from "@/lib/board/useBulkChangeStatus";
import { useChangeWorkItemStatus } from "@/lib/board/useChangeWorkItemStatus";
import { useWorkItemsBoard } from "@/lib/board/useWorkItemsBoard";
import type { BoardFilter } from "@/lib/workItems/schemas";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type Status = (typeof workItemStatusEnum.enumValues)[number];

type Project = { id: string; name: string; code: string };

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
  const { data: items, isLoading, isError } = useWorkItemsBoard(filters);
  const changeStatus = useChangeWorkItemStatus();
  const bulkChangeStatus = useBulkChangeStatus();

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

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {isError && <p className="text-sm text-destructive">Could not load the board.</p>}
      {items && items.length === 0 && <p className="text-sm text-muted-foreground">No items match these filters.</p>}

      {items && items.length > 0 && view === "kanban" && (
        <KanbanBoard
          items={items}
          onStatusChange={(id, status) => changeStatus.mutate({ id, status })}
          onSelectItem={setSelectedItemId}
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
              <li key={item.id} className="flex items-center gap-3 p-4 hover:bg-muted">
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
    </div>
  );
}
