import Link from "next/link";
import { ArrowRight, MessageCircleQuestion } from "lucide-react";

type NeedsYouItem = { id: string; shortRef: string; title: string };

// The whole point of the client page is answering "is anything waiting on
// me?". Making them find the Needs-you column and read it themselves buries
// the one thing that is actually actionable, so it gets said up front.
export function NeedsYouCallout({ items, token }: { items: NeedsYouItem[]; token: string }) {
  if (items.length === 0) return null;

  const [first] = items;
  const more = items.length - 1;

  return (
    <div className="surface-highlight rounded-2xl border border-status-info/35 bg-status-info/[0.07] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-status-info/15 text-status-info"
          >
            <MessageCircleQuestion className="size-5" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold text-status-info">
              {items.length === 1
                ? "One request is waiting on you"
                : `${items.length} requests are waiting on you`}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              <span className="font-mono text-xs">{first.shortRef}</span> — {first.title}
              {more > 0 && ` · and ${more} more`}
            </p>
          </div>
        </div>

        <Link
          href={`/p/${token}/items/${first.id}`}
          // --status-info is a deep ochre in light mode and a pale one in
          // dark, so a fixed white label would drop to ~2:1 contrast at night.
          // The foreground flips with the theme instead.
          className="group inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-status-info px-4 text-sm font-medium text-white shadow-xs transition-[filter] hover:brightness-95 focus-visible:ring-3 focus-visible:ring-status-info/40 focus-visible:outline-none dark:text-background"
        >
          {items.length === 1 ? "Answer now" : "Start with this one"}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
