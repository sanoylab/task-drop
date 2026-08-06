"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md p-8">
          <div className="space-y-2">
            <span
              aria-hidden
              className="mb-2 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"
            >
              <MessageSquarePlus className="size-5" />
            </span>
            <h1 className="title-face text-2xl">Before you get started</h1>
            <p className="text-muted-foreground">
              We&apos;ll remember this on this device, so you only need to enter it once.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
                className="h-11 text-base"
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
                className="h-11 text-base"
              />
            </div>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="h-11 w-full text-base">
              Continue
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            No account needed. We only use this to keep track of what you report.
          </p>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
