"use client";

import { useClientIdentity } from "@/lib/client/use-client-identity";

// Small standalone client component rather than a prop from IdentityGate —
// see identity-gate.tsx's comment on why identity can't be threaded down as
// a render-prop from the Server Component that renders both of them.
export function WelcomeLine() {
  const { identity } = useClientIdentity();
  if (!identity) return null;
  return <p className="text-sm text-muted-foreground">Welcome, {identity.name}.</p>;
}
