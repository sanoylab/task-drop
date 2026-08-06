import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

// A styled *native* <select>, deliberately: it keeps real keyboard and mobile
// behaviour, works inside the board's single-key shortcut handler (which skips
// events originating in SELECT), and leaves Playwright's selectOption() and the
// existing aria-labels working untouched. A JS combobox would cost all three.
function Select({
  className,
  containerClassName,
  children,
  ...props
}: React.ComponentProps<"select"> & { containerClassName?: string }) {
  return (
    // Width lives on the wrapper, not the <select>: the chevron is positioned
    // against this box, so sizing the inner element instead leaves the icon
    // stranded at the far edge of a full-width container.
    <div className={cn("relative inline-flex w-full items-center", containerClassName)}>
      <select
        data-slot="select"
        className={cn(
          "h-9 w-full appearance-none rounded-lg border border-input bg-card py-1 pr-8 pl-2.5 text-sm text-foreground shadow-xs transition-colors outline-none",
          "hover:border-ring/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40",
          "disabled:pointer-events-none disabled:opacity-50",
          "dark:bg-input/25",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" />
    </div>
  );
}

export { Select };
