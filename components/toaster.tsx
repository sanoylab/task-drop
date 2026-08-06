"use client";

import { Toast } from "@base-ui/react/toast";
import { ToastAction, ToastClose, ToastDescription, ToastRoot, ToastTitle, ToastViewport } from "@/components/ui/toast";

// Renders whatever toasts the nearest ToastProvider's manager currently
// holds. Mount once per ToastProvider (see app/(owner)/layout.tsx).
export function Toaster() {
  // useToastManager is only exported as a value off the `Toast` namespace
  // object (index.parts.js) — @base-ui/react/toast's own top-level module
  // re-exports it `export type *` only, so importing it directly by name
  // resolves to a type, not the runtime hook (confirmed by tsc, not a guess).
  const { toasts } = Toast.useToastManager();

  return (
    <ToastViewport>
      {toasts.map((toast) => (
        <ToastRoot key={toast.id} toast={toast}>
          {toast.title && <ToastTitle>{toast.title}</ToastTitle>}
          {toast.description && <ToastDescription>{toast.description}</ToastDescription>}
          <div className="mt-2 flex items-center gap-3">
            {toast.actionProps && <ToastAction {...toast.actionProps} />}
            <ToastClose />
          </div>
        </ToastRoot>
      ))}
    </ToastViewport>
  );
}
