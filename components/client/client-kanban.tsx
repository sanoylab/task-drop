import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";

import { Badge } from "@/components/ui/badge";
import { TypeBadge } from "@/components/ui/status-badge";
import { formatRelativeTime } from "@/lib/format/relative-time";
import { cn } from "@/lib/utils";
import {
  BOARD_COLUMNS,
  CLIENT_COLUMN_LABELS,
  COLUMN_TONE,
  groupByColumn,
  type BoardColumn,
} from "@/lib/workItems/columns";

type Status = (typeof workItemStatusEnum.enumValues)[number];

type ClientItem = {
  id: string;
  shortRef: string;
  title: string;
  status: Status;
  type: (typeof workItemTypeEnum.enumValues)[number];
  clientImpact: (typeof clientImpactEnum.enumValues)[number];
  createdAt: Date | string;
  updatedAt: Date | string;
};

// What a card says at its foot, by stage. Only the two stages that imply the
// client should do something get a call to action; the rest just carry time.
function stageAction(status: Status): { label: string; className: string } | null {
  if (status === "needs_info") return { label: "Answer", className: "text-status-info" };
  if (status === "ready_to_test") return { label: "Check it", className: "text-status-test" };
  return null;
}

function ItemCard({ item, token, column }: { item: ClientItem; token: string; column: BoardColumn }) {
  const isDeclined = item.status === "declined";
  const action = stageAction(item.status);
  const time =
    column === "new"
      ? `Reported ${formatRelativeTime(item.createdAt)}`
      : `Updated ${formatRelativeTime(item.updatedAt)}`;

  return (
    <Link
      href={`/p/${token}/items/${item.id}`}
      className={cn(
        "group block rounded-2xl border border-border bg-card p-4 transition-all duration-150",
        "hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md",
        "focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        isDeclined && "opacity-65 hover:opacity-100",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[0.9375rem] leading-snug font-medium text-balance">{item.title}</p>
        <ArrowUpRight
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[0.6875rem] text-muted-foreground">{item.shortRef}</span>
        <TypeBadge type={item.type} size="sm" />
        {isDeclined && (
          <Badge variant="neutral" size="sm">
            Not planned
          </Badge>
        )}
      </div>

      {/* A ruled footer gives every card the same baseline, so a column of
          them reads as a set rather than as loose paragraphs. */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <span className="text-xs text-muted-foreground">{time}</span>
        {action && (
          <span className={cn("flex items-center gap-1 text-xs font-semibold", action.className)}>
            {action.label}
            <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        )}
      </div>
    </Link>
  );
}

// The client's view of the same four stages the owner sees, read-only: status
// is the owner's to set and the client's to follow, so there is no drag, no
// select, and no affordance suggesting otherwise.
//
// Only "Needs you" is drawn as a panel. Four identical boxes made the column
// chrome the loudest thing on the page and gave the one column that needs
// action no more weight than the other three; here the exception is the only
// thing framed.
export function ClientKanban({ items, token }: { items: ClientItem[]; token: string }) {
  const grouped = groupByColumn(items);

  return (
    <div className="grid gap-x-5 gap-y-6 md:grid-cols-4 md:items-start">
      {BOARD_COLUMNS.map((column) => {
        const tone = COLUMN_TONE[column];
        const columnItems = grouped[column];
        const isBlocked = column === "blocked";
        const hasItems = columnItems.length > 0;
        const highlight = isBlocked && hasItems;

        return (
          <section
            key={column}
            aria-label={CLIENT_COLUMN_LABELS[column]}
            className={cn(
              "flex flex-col gap-3 rounded-2xl p-3 transition-colors",
              highlight
                ? "border border-status-info/35 bg-status-info/[0.07]"
                : "border border-transparent",
              // On a phone the column that needs their attention comes first;
              // an empty column is noise rather than reassurance at that width.
              highlight && "order-first md:order-none",
              !hasItems && "max-md:hidden",
            )}
          >
            <header className="space-y-2">
              <div className="flex items-center gap-2 px-0.5">
                <h3
                  className={cn(
                    "text-sm font-semibold tracking-tight",
                    highlight ? tone.text : "text-foreground",
                  )}
                >
                  {CLIENT_COLUMN_LABELS[column]}
                </h3>
                <span className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">
                  {columnItems.length}
                </span>
              </div>
              {/* The stage colour lives in one confident rule rather than a
                  box outline, a dot and a bar all repeating it. */}
              <div className={cn("h-0.5 rounded-full", tone.bar, !hasItems && "opacity-35")} />
            </header>

            {hasItems ? (
              <ul className="flex flex-col gap-3">
                {columnItems.map((item) => (
                  <li key={item.id}>
                    <ItemCard item={item} token={token} column={column} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-0.5 py-3 text-xs text-muted-foreground">Nothing here yet</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
