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
import { projectHue, projectInitials } from "@/lib/client/project-accent";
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
        <header
          className="paper-grain project-accent relative overflow-hidden border-b border-border"
          style={{ "--project-h": String(projectHue(project)) } as React.CSSProperties}
        >
          {/* The band is tinted with the project's own hue, so two clients
              never open the same-looking page. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(120% 140% at 8% -30%, var(--project-accent-soft), transparent 60%)",
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -bottom-32 size-[24rem] rounded-full bg-status-info/10 blur-3xl"
          />

          <div className="relative mx-auto max-w-6xl px-6 pt-8 pb-9 sm:px-8">
            {/* Out of the composition's flow: a utility control, not part of
                the hero's hierarchy. */}
            <div className="absolute top-6 right-6 sm:right-8">
              <ThemeToggle />
            </div>

            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 space-y-4">
                <div className="flex items-start gap-4">
                  <span
                    aria-hidden
                    className="grid size-14 shrink-0 place-items-center rounded-2xl text-lg font-bold shadow-sm ring-1 ring-black/5"
                    style={{
                      background: "var(--project-accent)",
                      color: "var(--card)",
                    }}
                  >
                    {projectInitials(project.name)}
                  </span>

                  <div className="min-w-0 space-y-1">
                    {project.clientName && (
                      <p className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
                        {project.clientName}
                      </p>
                    )}
                    <h1 className="title-face text-4xl leading-[1.05] text-balance sm:text-[3rem]">
                      {project.name}
                    </h1>
                  </div>
                </div>

                <p className="max-w-md text-muted-foreground text-pretty">
                  <WelcomeLine /> Everything you&apos;ve reported, and where it stands.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    href={`/p/${token}/new`}
                    className={cn(buttonVariants({ size: "lg" }), "h-11 px-5 text-base")}
                  >
                    <MessageSquarePlus className="size-4" />
                    Report something
                  </Link>
                  {needsYouCount > 0 && (
                    <a
                      href="#needs-you"
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-status-info/35 bg-status-info/10 px-4 text-sm font-semibold text-status-info transition-colors hover:bg-status-info/15 focus-visible:ring-3 focus-visible:ring-status-info/30 focus-visible:outline-none"
                    >
                      <span aria-hidden className="size-1.5 rounded-full bg-status-info" />
                      {needsYouCount} waiting on you
                    </a>
                  )}
                </div>
              </div>

              {/* The status object, given the weight a 2px bar could never
                  carry — and a card so it reads as a thing, not a decoration. */}
              {items.length > 0 && (
                <div className="surface-highlight shrink-0 rounded-2xl border border-border bg-card/70 p-5 backdrop-blur-sm">
                  <ProjectProgress items={items} />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8 sm:px-8">
          {/* Serialised for the client component: Dates cross the RSC
              boundary fine, but the filter/sort helpers are plain functions
              shared with the unit tests, which work in ISO strings. */}
          <RequestInbox
            token={token}
            refHint={items[0]?.shortRef ?? `${project.code}-1`}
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
