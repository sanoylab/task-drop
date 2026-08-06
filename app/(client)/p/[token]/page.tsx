import { notFound, redirect } from "next/navigation";
import { IdentityGate } from "@/components/client/identity-gate";
import { WelcomeLine } from "@/components/client/welcome-line";
import { resolveAccessLinkByToken } from "@/lib/accessLinks/service";
import { getClientSession } from "@/lib/auth/session";
import { getProject } from "@/lib/projects/service";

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

  return (
    <IdentityGate>
      <div className="mx-auto max-w-xl space-y-4 p-8">
        <h1 className="text-xl font-semibold">{project.name}</h1>
        <WelcomeLine />
        <p className="text-sm text-muted-foreground">The report form and item list land in P4.4.</p>
      </div>
    </IdentityGate>
  );
}
