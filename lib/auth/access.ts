import { getOwnerSession } from "./session";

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
  // /p/{token}) lands in Phase 4 (P4.1/P4.2) — this contract (signature,
  // return shape) is final now so every call site is already wired to it;
  // Phase 4 only has to fill in this branch.
  void projectId;
  return null;
}
