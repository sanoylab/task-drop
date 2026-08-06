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

// Project-level access (above) isn't enough for a single work item once
// canViewAllItems is false — SPEC.md: "canViewAllItems decides whether the
// client sees every item in the project or only items submitted through
// their link." Used by the item detail page/comment routes (P4.6) so a
// scoped-link client can't view or comment on another submitter's item by
// guessing its id.
export function canAccessWorkItem(access: ProjectAccessGrant, workItem: { accessLinkId: string | null }): boolean {
  if (access.role === "owner") return true;
  if (access.canViewAllItems) return true;
  return workItem.accessLinkId === access.accessLinkId;
}
