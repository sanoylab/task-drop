import Link from "next/link";
import { MessageSquarePlus } from "lucide-react";
import { RequestInbox } from "@/components/client/request-inbox";
import { IdentityGate } from "@/components/client/identity-gate";
import { ProjectProgress } from "@/components/client/project-progress";
import { StickyProjectBar } from "@/components/client/sticky-project-bar";
import { WelcomeLine } from "@/components/client/welcome-line";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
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

  const needsYouCount = items.filter((item) => item.status === "needs_info").length;

  return (
    <IdentityGate>
      <div className="min-h-screen">
        <StickyProjectBar
          projectName={project.name}
          token={token}
          needsYouCount={needsYouCount}
        />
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

          <div className="relative mx-auto max-w-6xl px-6 pt-7 pb-8 sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                {project.clientName && (
                  <p className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
                    {project.clientName}
                  </p>
                )}
                <h1 className="title-face text-4xl text-balance sm:text-[2.75rem]">{project.name}</h1>
                <p className="text-muted-foreground text-pretty">
                  <WelcomeLine /> Everything you&apos;ve reported, and where it stands.
                </p>
              </div>
              <ThemeToggle />
            </div>

            <div className="mt-7 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              {items.length > 0 && <ProjectProgress items={items} />}

              <div className="flex flex-col gap-2 sm:items-end">
                <div className="flex flex-wrap items-center gap-2">
                  {needsYouCount > 0 && (
                    <a
                      href="#needs-you"
                      className="inline-flex items-center gap-1.5 rounded-full border border-status-info/35 bg-status-info/10 px-3 py-1.5 text-sm font-semibold text-status-info transition-colors hover:bg-status-info/15 focus-visible:ring-3 focus-visible:ring-status-info/30 focus-visible:outline-none"
                    >
                      <span aria-hidden className="size-1.5 rounded-full bg-status-info" />
                      {needsYouCount} waiting on you
                    </a>
                  )}
                  <Link
                    href={`/p/${token}/new`}
                    className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-base")}
                  >
                    <MessageSquarePlus className="size-4" />
                    Report something
                  </Link>
                </div>
                <p className="text-sm text-muted-foreground text-pretty sm:text-right">
                  Paste a screenshot or record a voice note — whatever&apos;s easiest.
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8 sm:px-8">
          {/* Serialised for the client component: Dates cross the RSC
              boundary fine, but the filter/sort helpers are plain functions
              shared with the unit tests, which work in ISO strings. */}
          <RequestInbox
            token={token}
            items={items.map((item) => ({
              id: item.id,
              shortRef: item.shortRef,
              title: item.title,
              status: item.status,
              type: item.type,
              createdAt: item.createdAt.toISOString(),
              updatedAt: item.updatedAt.toISOString(),
            }))}
          />

          <p className="pt-2 text-center text-xs text-muted-foreground">
            Only you and the team working on {project.name} can see this page.
          </p>
        </main>
      </div>
    </IdentityGate>
  );
}
