import Link from "next/link";
import { IdentityGate } from "@/components/client/identity-gate";
import { WelcomeLine } from "@/components/client/welcome-line";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { resolveClientEntry } from "@/lib/accessLinks/entry";
import { cn } from "@/lib/utils";
import { listWorkItemsByProject, listWorkItemsByProjectAndAccessLink } from "@/lib/workItems/service";
import { WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";

export default async function ClientEntryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { accessLink, project } = await resolveClientEntry(token);

  // SPEC.md: "canViewAllItems decides whether the client sees every item in
  // the project or only items submitted through their link."
  const items = accessLink.canViewAllItems
    ? await listWorkItemsByProject(project.id)
    : await listWorkItemsByProjectAndAccessLink(project.id, accessLink.id);

  return (
    <IdentityGate>
      <div className="mx-auto max-w-xl space-y-6 p-8 text-base">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">{project.name}</h1>
            <WelcomeLine />
          </div>
          <ThemeToggle />
        </div>

        <Button size="lg" render={<Link href={`/p/${token}/new`} />}>
          Report something
        </Button>

        {items.length === 0 ? (
          <p className="text-muted-foreground">Nothing reported yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/p/${token}/items/${item.id}`}
                  className={cn(
                    "block space-y-1 p-4 hover:bg-muted",
                    item.status === "needs_info" && "bg-amber-50 dark:bg-amber-950/30",
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-medium">{item.title}</p>
                    <span className="shrink-0 text-sm font-medium text-muted-foreground">
                      {WORK_ITEM_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {item.shortRef} · {WORK_ITEM_TYPE_LABELS[item.type]}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </IdentityGate>
  );
}
