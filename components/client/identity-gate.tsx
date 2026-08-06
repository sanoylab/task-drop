"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClientIdentity } from "@/lib/client/use-client-identity";

type IdentityGateProps = {
  children: ReactNode;
};

// SPEC.md: "On first visit the client enters name and email once, kept in
// localStorage and attached to everything they submit." Gates the rest of
// the client UI (report form / item list, P4.4-P4.5) behind this one-time
// form; a returning visitor already has it in localStorage and skips
// straight through. `children` is plain pre-rendered JSX (this component's
// parent is a Server Component) — a downstream client component that needs
// the identity value itself calls useClientIdentity() again rather than
// receiving it as a prop, since functions/render-props can't cross the
// Server->Client boundary.
export function IdentityGate({ children }: IdentityGateProps) {
  const { identity, setIdentity } = useClientIdentity();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      setError("Please enter your name and email.");
      return;
    }
    setIdentity({ name: trimmedName, email: trimmedEmail });
  }

  // Still checking localStorage on mount — render nothing rather than
  // flashing the form for a returning visitor who already has an identity.
  if (identity === undefined) return null;

  if (identity === null) {
    return (
      <form onSubmit={handleSubmit} className="mx-auto max-w-sm space-y-4 p-8 text-base">
        <div>
          <h1 className="text-xl font-semibold">Before you get started</h1>
          <p className="text-muted-foreground">
            We&apos;ll remember this on this device, so you only need to enter it once.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="client-name" className="text-base">
            Name
          </Label>
          <Input
            id="client-name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Jordan Lee"
            className="h-10 text-base"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="client-email" className="text-base">
            Email
          </Label>
          <Input
            id="client-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="jordan@example.com"
            className="h-10 text-base"
          />
        </div>
        <Button type="submit" size="lg">
          Continue
        </Button>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </form>
    );
  }

  return <>{children}</>;
}
