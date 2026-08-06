import { getAccessLinkById, isAccessLinkValid } from "@/lib/accessLinks/service";
import { getClientSession, getOwnerSession } from "./session";

// Single enforcement point for project access — every client-facing Route
// Handler and Server Component must call this first, never re-derive access
// from cookies/queries themselves. See CLAUDE.md's Access model.
export type ProjectAccessGrant =
  | { role: "owner" }
  | { role: "client"; accessLinkId: string; canViewAllItems: boolean };

export async function requireProjectAccess(projectId: string): Promise<ProjectAccessGrant | null> {
  const ownerSession = await getOwnerSession();
  if (ownerSession) {
    return { role: "owner" };
  }

  // Client access via a per-project share-link cookie (projectAccessLinks,
  // /p/{token}, set by P4.2's entry route). The cookie only carries an
  // accessLinkId — revoked/expired is re-checked against the DB on every
  // call here, not trusted from the JWT's issue-time state, so a link
  // revoked after a client's cookie was set stops working immediately.
  const clientSession = await getClientSession();
  if (!clientSession) return null;

  const accessLink = await getAccessLinkById(clientSession.accessLinkId);
  if (!accessLink) return null;
  if (accessLink.projectId !== projectId) return null;
  if (!isAccessLinkValid(accessLink)) return null;

  return { role: "client", accessLinkId: accessLink.id, canViewAllItems: accessLink.canViewAllItems };
}
