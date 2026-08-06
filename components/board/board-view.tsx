"use client";

import { useState } from "react";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { useWorkItemsBoard } from "@/lib/board/useWorkItemsBoard";
import type { BoardFilter } from "@/lib/workItems/schemas";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type Project = { id: string; name: string; code: string };

const CONTROL_CLASSNAME =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

// SPEC.md's owner board filters: "project, type, status, impact, submitter,
// has attachments, and free text search." Kanban/list-view toggle,
// drag-and-drop, and a side panel land in P5.2/P5.3 — this is the data
// layer (P5.1) with just enough render to prove it end to end.
export function BoardView({ projects }: { projects: Project[] }) {
  const [filters, setFilters] = useState<BoardFilter>({});
  const { data: items, isLoading, isError } = useWorkItemsBoard(filters);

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
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {isError && <p className="text-sm text-destructive">Could not load the board.</p>}
      {items && items.length === 0 && <p className="text-sm text-muted-foreground">No items match these filters.</p>}
      {items && items.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 p-4">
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
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
