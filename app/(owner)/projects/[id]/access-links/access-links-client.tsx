"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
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
        <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-4">
          <p className="text-sm font-medium">Share this link now — it won&apos;t be shown again.</p>
          <Input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="access-link-label">Label</Label>
          <Input
            id="access-link-label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Ministry UAT team"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="access-link-expires">Expires (optional)</Label>
          <Input
            id="access-link-expires"
            type="date"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
          />
        </div>
        <Label className="w-fit">
          <input
            type="checkbox"
            checked={canViewAllItems}
            onChange={(event) => setCanViewAllItems(event.target.checked)}
          />
          Can view all items in this project
        </Label>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Creating…" : "Create access link"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      {initialAccessLinks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No access links yet. Create one above.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {initialAccessLinks.map((link) => (
            <li key={link.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-medium">{link.label || "Untitled link"}</p>
                <p className="text-xs text-muted-foreground">
                  {link.canViewAllItems ? "Can view all items" : "Submit only"}
                  {link.expiresAt ? ` · expires ${new Date(link.expiresAt).toLocaleDateString()}` : ""}
                  {link.revokedAt ? " · revoked" : ""}
                </p>
              </div>
              {!link.revokedAt && (
                <Button type="button" variant="outline" size="sm" onClick={() => handleRevoke(link.id)}>
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
