import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { IdentityGate } from "@/components/client/identity-gate";
import { WelcomeLine } from "@/components/client/welcome-line";
import { Button } from "@/components/ui/button";
import { resolveAccessLinkByToken } from "@/lib/accessLinks/service";
import { getClientSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { getProject } from "@/lib/projects/service";
import { listWorkItemsByProject, listWorkItemsByProjectAndAccessLink } from "@/lib/workItems/service";
import { WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

// SPEC.md: "Opening it sets a scoped, httpOnly cookie granting access to
// that project only," and "404 on invalid/revoked/expired token." The
// invalid-token 404 is decided right here on every visit (not just once at
// cookie-issue time), so a link revoked after a client already bookmarked
// it stops working on the very next load.
export default async function ClientEntryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const accessLink = await resolveAccessLinkByToken(token);
  if (!accessLink) notFound();

  const session = await getClientSession();
  if (session?.accessLinkId !== accessLink.id) {
    redirect(`/p/${token}/enter`);
  }

  const project = await getProject(accessLink.projectId);
  if (!project) notFound();

  // SPEC.md: "canViewAllItems decides whether the client sees every item in
  // the project or only items submitted through their link."
  const items = accessLink.canViewAllItems
    ? await listWorkItemsByProject(project.id)
    : await listWorkItemsByProjectAndAccessLink(project.id, accessLink.id);

  return (
    <IdentityGate>
      <div className="mx-auto max-w-xl space-y-6 p-8">
        <div>
          <h1 className="text-xl font-semibold">{project.name}</h1>
          <WelcomeLine />
        </div>

        <Button size="lg" render={<Link href={`/p/${token}/new`} />}>
          Report something
        </Button>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing reported yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn("space-y-1 p-4", item.status === "needs_info" && "bg-amber-50 dark:bg-amber-950/30")}
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="font-medium">{item.title}</p>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">
                    {WORK_ITEM_STATUS_LABELS[item.status]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.shortRef} · {WORK_ITEM_TYPE_LABELS[item.type]}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </IdentityGate>
  );
}
