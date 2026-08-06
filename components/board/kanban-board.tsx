"use client";

import { useState } from "react";
import { workItemStatusEnum } from "@/db/schema";
import type { BoardWorkItem } from "@/lib/board/useWorkItemsBoard";
import { cn } from "@/lib/utils";
import { WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

type Status = (typeof workItemStatusEnum.enumValues)[number];

type KanbanBoardProps = {
  items: BoardWorkItem[];
  onStatusChange: (id: string, status: Status) => void;
  onSelectItem: (id: string) => void;
  focusedItemId?: string | null;
};

// SPEC.md: "Kanban grouped by status with drag and drop." Native HTML5 DnD
// (draggable/onDragStart/onDrop) rather than a new dependency — nothing in
// CLAUDE.md's approved stack covers drag-and-drop, and this is simple
// enough not to need one. The per-card "Move to" <select> is the required
// keyboard-reachable alternative (SPEC.md's accessibility list) — it fires
// the exact same status change a successful drop would, so neither path is
// a second-class citizen.
export function KanbanBoard({ items, onStatusChange, onSelectItem, focusedItemId }: KanbanBoardProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<Status | null>(null);

  const columns = workItemStatusEnum.enumValues.map((status) => ({
    status,
    items: items.filter((item) => item.status === status),
  }));

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {columns.map((column) => (
        <div
          key={column.status}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOverStatus(column.status);
          }}
          onDragLeave={() => setDragOverStatus((prev) => (prev === column.status ? null : prev))}
          onDrop={(event) => {
            event.preventDefault();
            if (draggedId) onStatusChange(draggedId, column.status);
            setDraggedId(null);
            setDragOverStatus(null);
          }}
          className={cn(
            "w-64 shrink-0 space-y-2 rounded-lg border border-border p-2",
            dragOverStatus === column.status && "border-primary bg-muted/50",
          )}
        >
          <h3 className="px-1 text-sm font-semibold">
            {WORK_ITEM_STATUS_LABELS[column.status]}{" "}
            <span className="text-muted-foreground">({column.items.length})</span>
          </h3>
          <ul className="space-y-2">
            {column.items.map((item) => (
              <li
                key={item.id}
                draggable
                onDragStart={() => setDraggedId(item.id)}
                onDragEnd={() => setDraggedId(null)}
                className={cn(
                  "space-y-1.5 rounded-lg border border-border bg-background p-2 text-sm shadow-sm",
                  focusedItemId === item.id && "ring-2 ring-ring",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item.id)}
                  className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.shortRef} · {WORK_ITEM_TYPE_LABELS[item.type as keyof typeof WORK_ITEM_TYPE_LABELS]}
                  </p>
                </button>
                <label className="sr-only" htmlFor={`move-${item.id}`}>
                  Move &quot;{item.title}&quot; to a different status
                </label>
                <select
                  id={`move-${item.id}`}
                  value={item.status}
                  onChange={(event) => onStatusChange(item.id, event.target.value as Status)}
                  className="h-7 w-full rounded-md border border-input bg-transparent px-1 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {workItemStatusEnum.enumValues.map((status) => (
                    <option key={status} value={status}>
                      {WORK_ITEM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
            {column.items.length === 0 && <li className="px-1 text-xs text-muted-foreground">No items</li>}
          </ul>
        </div>
      ))}
    </div>
  );
}
