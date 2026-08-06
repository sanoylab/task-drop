import * as React from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

// Native <input type="checkbox"> with its default appearance removed and a
// drawn check laid over it. Same reasoning as ui/select.tsx: real semantics,
// real keyboard handling, and existing `check()` / aria-label based tests keep
// working — only the pixels change.
function Checkbox({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        data-slot="checkbox"
        className={cn(
          "peer size-4 appearance-none rounded-[0.3rem] border border-input bg-card shadow-xs transition-colors outline-none",
          "hover:border-ring/50",
          "checked:border-primary checked:bg-primary",
          "focus-visible:ring-3 focus-visible:ring-ring/40",
          "disabled:pointer-events-none disabled:opacity-50",
          "dark:bg-input/25 dark:checked:bg-primary",
          className,
        )}
        {...props}
      />
      <Check
        aria-hidden
        strokeWidth={3.5}
        className="pointer-events-none absolute size-2.5 text-primary-foreground opacity-0 transition-opacity peer-checked:opacity-100"
      />
    </span>
  );
}

export { Checkbox };
