"use client";

import { Toast } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// SPEC.md's P5.3 needs "toast-with-undo on failure." @base-ui/react already
// ships a Toast primitive (bundled with the existing shadcn/base-ui
// dependency from P1.2 — no new package), so this wraps it rather than
// adding sonner or another toast library.
export const ToastProvider = Toast.Provider;

export function ToastViewport({ className, ...props }: React.ComponentProps<typeof Toast.Viewport>) {
  return (
    <Toast.Portal>
      <Toast.Viewport
        className={cn("fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2", className)}
        {...props}
      />
    </Toast.Portal>
  );
}

export function ToastRoot({ className, ...props }: React.ComponentProps<typeof Toast.Root>) {
  return (
    <Toast.Root
      className={cn(
        "surface-highlight rounded-xl border border-border bg-popover p-4 shadow-lg backdrop-blur-xl",
        "data-[starting-style]:translate-x-full data-[starting-style]:opacity-0",
        "data-[ending-style]:translate-x-4 data-[ending-style]:opacity-0",
        "transition-all duration-200",
        className,
      )}
      {...props}
    />
  );
}

export function ToastTitle(props: React.ComponentProps<typeof Toast.Title>) {
  return <Toast.Title className="text-sm font-medium" {...props} />;
}

export function ToastDescription(props: React.ComponentProps<typeof Toast.Description>) {
  return <Toast.Description className="text-sm text-muted-foreground" {...props} />;
}

export function ToastAction({ className, ...props }: React.ComponentProps<typeof Toast.Action>) {
  return (
    <Toast.Action
      className={cn("text-sm font-medium text-primary underline underline-offset-2", className)}
      {...props}
    />
  );
}

export function ToastClose({ className, ...props }: React.ComponentProps<typeof Toast.Close>) {
  return (
    <Toast.Close aria-label="Dismiss" className={cn("text-muted-foreground hover:text-foreground", className)} {...props}>
      <X className="size-4" />
    </Toast.Close>
  );
}
