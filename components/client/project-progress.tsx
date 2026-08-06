import type { workItemStatusEnum } from "@/db/schema";

import { cn } from "@/lib/utils";
import { BOARD_COLUMNS, CLIENT_COLUMN_LABELS, COLUMN_TONE, groupByColumn } from "@/lib/workItems/columns";

type Status = (typeof workItemStatusEnum.enumValues)[number];

// A stacked distribution bar, not a "progress bar": it shows where every
// request currently sits rather than implying a single linear percentage.
// The headline number is the one thing a client actually wants to know —
// how much is finished.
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
    label: CLIENT_COLUMN_LABELS[column],
  })).filter((segment) => segment.count > 0);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-7">
      <div className="flex items-baseline gap-2 sm:flex-col sm:items-start sm:gap-0">
        <span className="title-face text-5xl leading-none tabular-nums">{percent}%</span>
        <span className="text-sm text-muted-foreground">complete</span>
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div
          className="flex h-2.5 gap-1 overflow-hidden rounded-full"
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

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {segments.map(({ column, count, tone, label }) => (
            <span key={column} className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span aria-hidden className={cn("size-1.5 rounded-full", tone.dot)} />
              <span className="font-medium text-foreground tabular-nums">{count}</span>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
