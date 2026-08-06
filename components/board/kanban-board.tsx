"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { workItemStatusEnum } from "@/db/schema";
import type { clientImpactEnum, workItemTypeEnum } from "@/db/schema";
import type { BoardWorkItem } from "@/lib/board/useWorkItemsBoard";
import { ImpactBadge, StatusBadge, TypeBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import {
  BOARD_COLUMNS,
  COLUMN_TONE,
  OWNER_COLUMN_LABELS,
  groupByColumn,
  isSecondaryStatus,
  statusForDrop,
  type BoardColumn,
} from "@/lib/workItems/columns";
import { WORK_ITEM_STATUS_LABELS } from "@/lib/workItems/labels";

type Status = (typeof workItemStatusEnum.enumValues)[number];

type KanbanBoardProps = {
  items: BoardWorkItem[];
  onStatusChange: (id: string, status: Status) => void;
  onSelectItem: (id: string) => void;
  focusedItemId?: string | null;
};

// SPEC.md: "Kanban grouped by status with drag and drop." Native HTML5 DnD
// rather than a new dependency — nothing in CLAUDE.md's approved stack covers
// it, and this is simple enough not to need one.
//
// The board shows four columns (New / In progress / Blocked / Done) while the
// database keeps all six statuses; see lib/workItems/columns.ts. The per-card
// select is the keyboard-reachable alternative to dragging AND the only way to
// reach the two secondary statuses, so it lists all six.
export function KanbanBoard({ items, onStatusChange, onSelectItem, focusedItemId }: KanbanBoardProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<BoardColumn | null>(null);

  const grouped = groupByColumn(items);

  function handleDrop(column: BoardColumn) {
    const dragged = items.find((item) => item.id === draggedId);
    if (dragged) {
      const next = statusForDrop(dragged.status as Status, column);
      if (next) onStatusChange(dragged.id, next);
    }
    setDraggedId(null);
    setDragOverColumn(null);
  }

  return (
    // Four columns fit a laptop screen, so they get a grid rather than the
    // horizontal scroller six needed — no sideways scrolling to reach Done.
    <div className="grid items-start gap-3 pb-4 sm:grid-cols-2 xl:grid-cols-4">
      {BOARD_COLUMNS.map((column) => {
        const tone = COLUMN_TONE[column];
        const columnItems = grouped[column];
        const isTarget = dragOverColumn === column;

        return (
          <section
            key={column}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOverColumn(column);
            }}
            onDragLeave={() => setDragOverColumn((prev) => (prev === column ? null : prev))}
            onDrop={(event) => {
              event.preventDefault();
              handleDrop(column);
            }}
            className={cn(
              "flex min-w-0 flex-col rounded-xl border border-border/70 bg-muted/40 transition-colors",
              isTarget && "border-primary/50 bg-primary/5 ring-2 ring-primary/20",
            )}
          >
            <div className={cn("h-1 rounded-t-xl", tone.bar)} />

            <header className="flex items-center gap-2 px-3.5 py-3">
              <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} />
              <h3 className="text-sm font-semibold tracking-tight">{OWNER_COLUMN_LABELS[column]}</h3>
              <span className="ml-auto rounded-full bg-background px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums shadow-xs">
                {columnItems.length}
              </span>
            </header>

            <ul className="flex flex-1 flex-col gap-2 px-2 pb-2">
              {columnItems.map((item) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedId(item.id)}
                  onDragEnd={() => setDraggedId(null)}
                  className={cn(
                    "group surface-highlight cursor-grab rounded-xl border border-border bg-card p-3.5 transition-all",
                    "hover:-translate-y-px hover:border-primary/30 hover:shadow-md",
                    "active:cursor-grabbing",
                    draggedId === item.id && "opacity-40",
                    focusedItemId === item.id && "border-primary/50 ring-2 ring-primary/25",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className="block w-full rounded text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[0.6875rem] font-medium tracking-tight text-muted-foreground">
                        {item.shortRef}
                      </span>
                      <GripVertical
                        aria-hidden
                        className="ml-auto size-3.5 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground/60"
                      />
                    </div>
                    <p className="mt-1 text-sm leading-snug font-medium text-balance">{item.title}</p>
                  </button>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {/* A card sitting in "In progress" because it is actually
                        ready to test says so, rather than hiding the state. */}
                    {isSecondaryStatus(item.status as Status) && (
                      <StatusBadge status={item.status as Status} size="sm" />
                    )}
                    <TypeBadge type={item.type as (typeof workItemTypeEnum.enumValues)[number]} size="sm" />
                    {item.clientImpact === "blocking" && (
                      <ImpactBadge
                        impact={item.clientImpact as (typeof clientImpactEnum.enumValues)[number]}
                        size="sm"
                      />
                    )}
                    {item.submittedByName && (
                      <span className="ml-auto truncate text-[0.6875rem] text-muted-foreground">
                        {item.submittedByName}
                      </span>
                    )}
                  </div>

                  <label className="sr-only" htmlFor={`move-${item.id}`}>
                    Change status of &quot;{item.title}&quot;
                  </label>
                  <select
                    id={`move-${item.id}`}
                    value={item.status}
                    onChange={(event) => onStatusChange(item.id, event.target.value as Status)}
                    className={cn(
                      "mt-2 h-7 w-full rounded-md border border-input bg-transparent px-1.5 text-xs text-muted-foreground outline-none transition-opacity",
                      "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                      "focus-visible:border-ring focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40",
                    )}
                  >
                    {workItemStatusEnum.enumValues.map((status) => (
                      <option key={status} value={status}>
                        {WORK_ITEM_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}

              {columnItems.length === 0 && (
                <li
                  className={cn(
                    "rounded-xl border border-dashed border-border/70 px-3 py-6 text-center text-xs text-muted-foreground transition-colors",
                    isTarget && "border-primary/40 text-primary",
                  )}
                >
                  {isTarget ? "Drop here" : "Nothing here"}
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
