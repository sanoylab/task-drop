import type { workItemStatusEnum } from "@/db/schema";

import { cn } from "@/lib/utils";
import { BOARD_COLUMNS, COLUMN_TONE, groupByColumn } from "@/lib/workItems/columns";

type Status = (typeof workItemStatusEnum.enumValues)[number];

// A stacked distribution bar, not a "progress bar": it shows where every
// request currently sits rather than implying one linear track.
//
// The per-stage legend that used to sit under this bar is gone — the inbox's
// filter chips a few pixels below carry exactly the same four counts, and are
// clickable besides. This keeps the part chips can't do (proportion, at a
// glance) and drops the part they do better.
export function ProjectProgress({ items }: { items: { status: Status }[] }) {
  const grouped = groupByColumn(items);
  const total = items.length;
  if (total === 0) return null;

  const doneCount = grouped.done.length;
  const percent = Math.round((doneCount / total) * 100);

  const segments = BOARD_COLUMNS.map((column) => ({
    column,
    count: grouped[column].length,
    tone: COLUMN_TONE[column],
  })).filter((segment) => segment.count > 0);

  return (
    <div className="max-w-md space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          <span className="text-base font-semibold text-foreground tabular-nums">{doneCount}</span>{" "}
          of <span className="font-semibold text-foreground tabular-nums">{total}</span> requests
          closed
        </p>
        <span className="title-face text-2xl leading-none tabular-nums">{percent}%</span>
      </div>

      <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`${doneCount} of ${total} requests closed`}
      >
        {segments.map(({ column, count, tone }) => (
          <span
            key={column}
            className={cn("block rounded-full", tone.bar)}
            style={{ flexGrow: count }}
          />
        ))}
      </div>
    </div>
  );
}
