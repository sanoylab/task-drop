import type { workItemStatusEnum } from "@/db/schema";

import { formatRelativeTime } from "@/lib/format/relative-time";
import { cn } from "@/lib/utils";
import { BOARD_COLUMNS, COLUMN_TONE, groupByColumn } from "@/lib/workItems/columns";

type Status = (typeof workItemStatusEnum.enumValues)[number];
type ProgressItem = { status: Status; updatedAt: Date | string };

// r chosen so the circumference is exactly 100 — stroke-dasharray then takes
// percentages directly, with no arithmetic per segment.
const RADIUS = 15.9155;

// A segmented ring rather than a bar. Same information — where all the requests
// sit — but it reads as a status object rather than a loading indicator, and it
// gives the header a focal point that a 2px bar never could.
export function ProjectProgress({ items }: { items: ProgressItem[] }) {
  const grouped = groupByColumn(items);
  const total = items.length;
  if (total === 0) return null;

  const doneCount = grouped.done.length;
  const percent = Math.round((doneCount / total) * 100);

  // The freshest activity across the whole project — the one number that tells
  // a client whether anything is happening at all.
  const lastUpdated = items.reduce<number>((latest, item) => {
    const ms = new Date(item.updatedAt).getTime();
    return Number.isNaN(ms) ? latest : Math.max(latest, ms);
  }, 0);

  let offset = 0;
  const segments = BOARD_COLUMNS.map((column) => {
    const count = grouped[column].length;
    const share = (count / total) * 100;
    const segment = { column, count, share, offset };
    offset += share;
    return segment;
  }).filter((segment) => segment.count > 0);

  return (
    <div className="flex items-center gap-5">
      <div className="relative size-[104px] shrink-0">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" role="img"
             aria-label={`${doneCount} of ${total} requests closed`}>
          <circle
            cx="18" cy="18" r={RADIUS} fill="none"
            className="stroke-border" strokeWidth="3.2"
          />
          {segments.map(({ column, share, offset: start }) => (
            <circle
              key={column}
              cx="18" cy="18" r={RADIUS} fill="none"
              strokeWidth="3.2"
              strokeLinecap="round"
              // A hair of negative padding between arcs so adjacent segments
              // read as separate without a visible gap ring underneath.
              strokeDasharray={`${Math.max(share - 1.2, 0.6)} ${100 - Math.max(share - 1.2, 0.6)}`}
              strokeDashoffset={-start}
              // `text-status-*`, not `bg-status-*`: the stroke reads
              // currentColor, so a background class would leave every arc the
              // inherited ink colour — one solid dark ring.
              className={cn("transition-[stroke-dasharray] duration-500", COLUMN_TONE[column].text)}
              style={{ stroke: "currentColor" }}
            />
          ))}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="title-face text-2xl leading-none tabular-nums">{percent}%</span>
          <span className="text-[0.6875rem] text-muted-foreground">done</span>
        </div>
      </div>

      {/* Deliberately not a per-stage legend: the inbox's group headings and
          filter chips below already carry those four counts, and the ring's
          colours match their dots. This says the two things stated nowhere
          else on the page. */}
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{doneCount}</span> of{" "}
          <span className="font-semibold text-foreground tabular-nums">{total}</span> requests closed
        </p>
        {lastUpdated > 0 && (
          <p className="text-sm text-muted-foreground">
            Last update {formatRelativeTime(lastUpdated)}
          </p>
        )}
      </div>
    </div>
  );
}
