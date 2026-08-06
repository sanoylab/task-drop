"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Link2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { listAccessLinks } from "@/lib/accessLinks/service";

type AccessLink = Awaited<ReturnType<typeof listAccessLinks>>[number];

type AccessLinksClientProps = {
  projectId: string;
  initialAccessLinks: AccessLink[];
};

export function AccessLinksClient({ projectId, initialAccessLinks }: AccessLinksClientProps) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [canViewAllItems, setCanViewAllItems] = useState(true);
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/access-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label || undefined,
          canViewAllItems,
          expiresAt: expiresAt || undefined,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Something went wrong. Try again.");
        return;
      }
      const data = await response.json();
      setShareUrl(`${window.location.origin}/p/${data.token}`);
      setLabel("");
      setExpiresAt("");
      setCanViewAllItems(true);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(id: string) {
    await fetch(`/api/access-links/${id}/revoke`, { method: "POST" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {shareUrl && (
        <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <Link2 className="size-4" />
            Share this link now — it won&apos;t be shown again.
          </p>
          <Input
            readOnly
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="h-9 bg-card font-mono text-xs"
          />
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle>New access link</CardTitle>
            <CardDescription>
              Anyone with the link can submit requests — no account required.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="access-link-label">Label</Label>
                <Input
                  id="access-link-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Ministry UAT team"
                  className="h-9"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="access-link-expires">Expires (optional)</Label>
                <Input
                  id="access-link-expires"
                  type="date"
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                  className="h-9"
                />
              </div>
            </div>
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={canViewAllItems}
                onChange={(event) => setCanViewAllItems(event.target.checked)}
              />
              Can view all items in this project
            </label>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating…" : "Create access link"}
            </Button>
          </CardContent>
        </form>
      </Card>

      {initialAccessLinks.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 border-dashed p-10 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
            <Link2 className="size-5" />
          </span>
          <p className="font-medium">No access links yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Create one above and send it to your client to start collecting requests.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-border">
            {initialAccessLinks.map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-medium">{link.label || "Untitled link"}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={link.canViewAllItems ? "default" : "neutral"} size="sm">
                      {link.canViewAllItems ? "Can view all items" : "Submit only"}
                    </Badge>
                    {link.expiresAt && (
                      <Badge variant="outline" size="sm">
                        Expires {new Date(link.expiresAt).toLocaleDateString()}
                      </Badge>
                    )}
                    {link.revokedAt && (
                      <Badge variant="destructive" size="sm">
                        Revoked
                      </Badge>
                    )}
                  </div>
                </div>
                {!link.revokedAt && (
                  <Button type="button" variant="outline" size="sm" onClick={() => handleRevoke(link.id)}>
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
