import { notFound, redirect } from "next/navigation";
import { getClientSession } from "@/lib/auth/session";
import { getProject } from "@/lib/projects/service";
import { resolveAccessLinkByToken } from "./service";

// Shared by every page under app/(client)/p/[token]/* (the landing page,
// the submit form, and eventually the item detail page): resolve+validate
// the token on every visit (404 before ever touching cookies — SPEC.md's
// "404 on invalid/revoked/expired token"), then redirect through /enter if
// the browser doesn't already have a matching cookie. See P4.2's decisions
// log for why the cookie-set itself has to live in a sibling Route Handler.
export async function resolveClientEntry(token: string) {
  const accessLink = await resolveAccessLinkByToken(token);
  if (!accessLink) notFound();

  const session = await getClientSession();
  if (session?.accessLinkId !== accessLink.id) {
    redirect(`/p/${token}/enter`);
  }

  const project = await getProject(accessLink.projectId);
  if (!project) notFound();

  return { accessLink, project };
}
