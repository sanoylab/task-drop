"use client";

import { useClientIdentity } from "@/lib/client/use-client-identity";

// Small standalone client component rather than a prop from IdentityGate —
// see identity-gate.tsx's comment on why identity can't be threaded down as
// a render-prop from the Server Component that renders both of them.
export function WelcomeLine() {
  const { identity } = useClientIdentity();
  if (!identity) return null;
  // A <span>, not a <p>: this now appears inside a sentence on the project
  // page, and a <p> nested in a <p> is invalid HTML that React surfaces as a
  // hydration error. Callers that want it on its own line wrap it themselves.
  return <span>Welcome, {identity.name}.</span>;
}
