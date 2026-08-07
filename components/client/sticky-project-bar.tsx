"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MessageSquarePlus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The masthead scrolls away, and with forty requests below it that means the
// project name and the one action this page exists for both disappear. This
// slim bar takes over once the header is out of view.
//
// A scroll listener rather than IntersectionObserver: the trigger is a fixed
// distance, not an element, and rAF-throttling keeps it off the critical path.
export function StickyProjectBar({
  projectName,
  token,
  needsYouCount,
}: {
  projectName: string;
  token: string;
  needsYouCount: number;
}) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setShown(window.scrollY > 220);
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      // Kept mounted and hidden rather than unmounted, so it can transition and
      // so nothing reflows the page as it appears.
      aria-hidden={!shown}
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b border-border bg-background/85 backdrop-blur-xl transition-all duration-200",
        shown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-2.5 sm:px-8">
        <p className="title-face min-w-0 truncate text-base">{projectName}</p>

        {needsYouCount > 0 && (
          <a
            href="#needs-you"
            className="hidden shrink-0 items-center gap-1.5 rounded-full border border-status-info/35 bg-status-info/10 px-2.5 py-1 text-xs font-semibold text-status-info transition-colors hover:bg-status-info/15 sm:inline-flex"
          >
            <span aria-hidden className="size-1.5 rounded-full bg-status-info" />
            {needsYouCount} waiting on you
          </a>
        )}

        <Link
          href={`/p/${token}/new`}
          tabIndex={shown ? undefined : -1}
          className={cn(buttonVariants({ size: "sm" }), "ml-auto shrink-0")}
        >
          <MessageSquarePlus className="size-3.5" />
          Report something
        </Link>
      </div>
    </div>
  );
}
