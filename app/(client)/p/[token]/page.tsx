import Link from "next/link";
import { Inbox, MessageSquarePlus } from "lucide-react";
import { ClientKanban } from "@/components/client/client-kanban";
import { IdentityGate } from "@/components/client/identity-gate";
import { NeedsYouCallout } from "@/components/client/needs-you-callout";
import { ProjectProgress } from "@/components/client/project-progress";
import { WelcomeLine } from "@/components/client/welcome-line";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { resolveClientEntry } from "@/lib/accessLinks/entry";
import { cn } from "@/lib/utils";
import { listWorkItemsByProject, listWorkItemsByProjectAndAccessLink } from "@/lib/workItems/service";

export default async function ClientEntryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { accessLink, project } = await resolveClientEntry(token);

  // SPEC.md: "canViewAllItems decides whether the client sees every item in
  // the project or only items submitted through their link."
  const items = accessLink.canViewAllItems
    ? await listWorkItemsByProject(project.id)
    : await listWorkItemsByProjectAndAccessLink(project.id, accessLink.id);

  const needsYou = items.filter((item) => item.status === "needs_info");

  return (
    <IdentityGate>
      <div className="min-h-screen">
        {/* Masthead. Deliberately its own band rather than a card: the project
            name is the page's identity, and boxing it makes it just another
            widget competing with the board. */}
        <header className="relative overflow-hidden border-b border-border bg-sidebar/60">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-40 -left-24 size-[32rem] rounded-full bg-primary/10 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-32 -bottom-40 size-[26rem] rounded-full bg-status-info/10 blur-3xl"
          />

          <div className="relative mx-auto max-w-6xl px-6 pt-8 pb-9 sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                {project.clientName && (
                  <p className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
                    {project.clientName}
                  </p>
                )}
                <h1 className="title-face text-4xl text-balance sm:text-5xl">{project.name}</h1>
                <WelcomeLine />
              </div>
              <ThemeToggle />
            </div>

            {items.length > 0 && (
              <div className="mt-8">
                <ProjectProgress items={items} />
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={`/p/${token}/new`}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-11 w-full px-5 text-base sm:w-auto",
                )}
              >
                <MessageSquarePlus className="size-4" />
                Report something
              </Link>
              <p className="text-sm text-muted-foreground text-pretty">
                Paste a screenshot or record a voice note — whatever&apos;s easiest.
              </p>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8 sm:px-8">
          <NeedsYouCallout items={needsYou} token={token} />

          {items.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 border-dashed p-14 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
                <Inbox className="size-5" />
              </span>
              <p className="font-medium">Nothing reported yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                When you report something, it&apos;ll appear here so you can follow it all the way
                through.
              </p>
            </Card>
          ) : (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-muted-foreground">Your requests</h2>
              <ClientKanban items={items} token={token} />
            </section>
          )}

          <p className="pt-2 text-center text-xs text-muted-foreground">
            Only you and the team working on {project.name} can see this page.
          </p>
        </main>
      </div>
    </IdentityGate>
  );
}
