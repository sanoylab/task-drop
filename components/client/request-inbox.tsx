"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Inbox, Search, SearchX } from "lucide-react";

import { RequestDetailPanel } from "@/components/client/request-detail-panel";
import { Select } from "@/components/ui/select";
import { TypeBadge } from "@/components/ui/status-badge";
import { formatRelativeTime } from "@/lib/format/relative-time";
import {
  SORT_LABELS,
  countByStage,
  filterRequests,
  type ClientRequest,
  type SortOrder,
  type StageFilter,
} from "@/lib/client/request-filters";
import { cn } from "@/lib/utils";
import {
  BOARD_COLUMNS,
  CLIENT_COLUMN_LABELS,
  COLUMN_TONE,
  columnForStatus,
  type BoardColumn,
} from "@/lib/workItems/columns";
import { WORK_ITEM_STATUS_LABELS } from "@/lib/workItems/labels";

// "Needs you" leads: it is the only stage that is a to-do for the client. The
// rest run in pipeline order, with Done last because it is the least urgent
// and by far the largest group over time.
const GROUP_ORDER: BoardColumn[] = ["blocked", "in_progress", "new", "done"];

// How many rows a group shows before "Show more". Small enough that four
// groups still fit on one screen, large enough that a typical group needs no
// interaction at all.
const PAGE_SIZE = 8;

function StageChip({
  label,
  count,
  active,
  tone,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  tone?: "info";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
        active
          ? "border-transparent bg-primary text-primary-foreground"
          : tone === "info"
            ? "border-status-info/40 bg-status-info/10 text-status-info hover:bg-status-info/15"
            : "border-border bg-card text-muted-foreground hover:border-ring/40 hover:text-foreground",
      )}
    >
      {label}
      <span className="font-mono text-[0.6875rem] tabular-nums opacity-80">{count}</span>
    </button>
  );
}

function RequestRow({ item, onOpen }: { item: ClientRequest; onOpen: (id: string) => void }) {
  const column = columnForStatus(item.status);
  const isBlocked = column === "blocked";
  const isDeclined = item.status === "declined";
  const tone = COLUMN_TONE[column];

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className={cn(
          "group grid w-full gap-x-3 gap-y-1 px-3 py-3 text-left transition-colors sm:grid-cols-[7.5rem_1fr_auto_auto_auto] sm:items-center sm:py-2",
          "hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 focus-visible:outline-none",
          isBlocked && "bg-status-info/[0.07] hover:bg-status-info/[0.11]",
          isDeclined && "opacity-65 hover:opacity-100",
        )}
      >
        {/* Status, fixed-width on desktop so every title starts on the same
            vertical line — that alignment is most of what makes a long list
            scannable. */}
        <span
          className={cn(
            "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold whitespace-nowrap",
            isBlocked
              ? "border-status-info/25 bg-status-info/12 text-status-info"
              : "border-border bg-muted/60 text-muted-foreground",
          )}
        >
          <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} />
          {WORK_ITEM_STATUS_LABELS[item.status]}
        </span>

        {/* Wraps on a phone, truncates only where there is width to spare — a
            clipped title is useless on the screen most clients open this on. */}
        <span className="min-w-0 text-sm leading-snug font-medium sm:truncate">{item.title}</span>

        {/* One muted meta line on mobile; `sm:contents` dissolves the wrapper
            so these become grid cells of their own on desktop. */}
        <span className="flex items-center gap-2 sm:contents">
          <span className="font-mono text-[0.6875rem] text-muted-foreground">{item.shortRef}</span>
          <TypeBadge type={item.type} size="sm" className="hidden sm:inline-flex" />
          <span className="flex items-center gap-1.5 sm:justify-end">
            <time className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {formatRelativeTime(item.updatedAt)}
            </time>
            <ArrowRight
              aria-hidden
              className="hidden size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:block"
            />
          </span>
        </span>
      </button>
    </li>
  );
}

function Group({
  column,
  items,
  onOpen,
}: {
  column: BoardColumn;
  items: ClientRequest[];
  onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;

  const tone = COLUMN_TONE[column];
  const isBlocked = column === "blocked";
  const visible = expanded ? items : items.slice(0, PAGE_SIZE);
  const hidden = items.length - visible.length;

  return (
    <section
      // Anchor target for the header's "N waiting on you" link.
      id={isBlocked ? "needs-you" : undefined}
      aria-label={CLIENT_COLUMN_LABELS[column]}
      className="scroll-mt-16"
    >
      <header className="flex items-center gap-2 px-1 pt-4 pb-2">
        <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} />
        <h3
          className={cn(
            "text-xs font-bold tracking-wide uppercase",
            isBlocked ? tone.text : "text-muted-foreground",
          )}
        >
          {CLIENT_COLUMN_LABELS[column]}
        </h3>
        <span className="ml-auto font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
          {items.length}
        </span>
      </header>

      <div
        className={cn(
          "surface-highlight overflow-hidden rounded-xl border bg-card",
          isBlocked ? "border-status-info/35" : "border-border",
        )}
      >
        <ul className="divide-y divide-border">
          {visible.map((item) => (
            <RequestRow key={item.id} item={item} onOpen={onOpen} />
          ))}
        </ul>

        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="w-full border-t border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            Show {hidden} more
          </button>
        )}
      </div>
    </section>
  );
}

// SPEC.md's client view, built for volume rather than for the seven-item demo:
// one line per request, grouped by stage, with search, stage filters and sort
// on top. The filtering itself lives in lib/client/request-filters.ts so it is
// unit-tested independently of this component.
export function RequestInbox({
  items,
  token,
  refHint,
}: {
  items: ClientRequest[];
  token: string;
  // A real reference from this project, so the placeholder doesn't tell a
  // Northwind client to search for "#DEMO-31".
  refHint: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [sort, setSort] = useState<SortOrder>("recent");

  // Counts come from the unfiltered set: the chips are navigation, so they
  // must not all collapse to zero the moment one is selected.
  const counts = useMemo(() => countByStage(items), [items]);
  const visible = useMemo(() => filterRequests(items, { query, stage, sort }), [items, query, stage, sort]);

  const grouped = useMemo(() => {
    const map = new Map<BoardColumn, ClientRequest[]>();
    for (const column of BOARD_COLUMNS) map.set(column, []);
    for (const item of visible) map.get(columnForStatus(item.status))!.push(item);
    return map;
  }, [visible]);

  const isFiltered = query.trim() !== "" || stage !== "all";

  return (
    <div className="space-y-4">
      {openId && (
        <RequestDetailPanel itemId={openId} token={token} onClose={() => setOpenId(null)} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search your requests"
            placeholder={`Search requests or #${refHint}…`}
            className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm shadow-xs transition-colors outline-none placeholder:text-muted-foreground hover:border-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/25"
          />
        </div>

        <Select
          aria-label="Sort requests"
          containerClassName="w-auto min-w-44"
          className="h-10"
          value={sort}
          onChange={(event) => setSort(event.target.value as SortOrder)}
        >
          {(Object.keys(SORT_LABELS) as SortOrder[]).map((value) => (
            <option key={value} value={value}>
              {SORT_LABELS[value]}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <StageChip
          label="All"
          count={counts.all}
          active={stage === "all"}
          onClick={() => setStage("all")}
        />
        {GROUP_ORDER.filter((column) => counts[column] > 0).map((column) => (
          <StageChip
            key={column}
            label={CLIENT_COLUMN_LABELS[column]}
            count={counts[column]}
            active={stage === column}
            tone={column === "blocked" ? "info" : undefined}
            onClick={() => setStage(stage === column ? "all" : column)}
          />
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-12 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
            {isFiltered ? <SearchX className="size-5" /> : <Inbox className="size-5" />}
          </span>
          <p className="font-medium">{isFiltered ? "No matches" : "Nothing reported yet"}</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {isFiltered
              ? "Nothing matches that search. Try a different word, or clear the filters."
              : "When you report something, it'll appear here so you can follow it all the way through."}
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStage("all");
              }}
              className="mt-1 text-sm font-medium text-primary hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div>
          {GROUP_ORDER.map((column) => (
            <Group key={column} column={column} items={grouped.get(column) ?? []} onOpen={setOpenId} />
          ))}
        </div>
      )}
    </div>
  );
}
