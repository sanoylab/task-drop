"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

// One QueryClient per browser tab (useState lazy-init, not module scope) —
// otherwise a client mounted during SSR could leak cached data across
// requests/users. Owner-only for now (SPEC.md's "TanStack Query for
// client-side polling" is specifically the board's data layer).
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
