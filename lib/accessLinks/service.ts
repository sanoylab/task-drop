import { desc, eq } from "drizzle-orm";
import { projectAccessLinks } from "@/db/schema";
import { db } from "@/lib/db/client";
import type { CreateAccessLinkInput } from "./schemas";
import { generateAccessToken, hashAccessToken } from "./token";

export async function listAccessLinks(projectId: string) {
  return db.query.projectAccessLinks.findMany({
    where: eq(projectAccessLinks.projectId, projectId),
    orderBy: [desc(projectAccessLinks.createdAt)],
  });
}

export async function getAccessLinkById(id: string) {
  return db.query.projectAccessLinks.findFirst({ where: eq(projectAccessLinks.id, id) });
}

// Shared by requireProjectAccess (re-checked on every request, not just at
// cookie-issue time — a JWT can't reflect a revocation that happens later)
// and resolveAccessLinkByToken (the /p/{token} entry point).
export function isAccessLinkValid(link: { revokedAt: Date | null; expiresAt: Date | null }): boolean {
  if (link.revokedAt) return false;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return false;
  return true;
}

// SPEC.md's /p/{token} entry: "404 on invalid/revoked/expired token." Looks
// up by tokenHash (never the raw token, which is never persisted) and
// applies the same validity check requireProjectAccess uses.
export async function resolveAccessLinkByToken(rawToken: string) {
  const tokenHash = hashAccessToken(rawToken);
  const link = await db.query.projectAccessLinks.findFirst({ where: eq(projectAccessLinks.tokenHash, tokenHash) });
  if (!link || !isAccessLinkValid(link)) return null;
  return link;
}

export async function markAccessLinkUsed(id: string) {
  await db.update(projectAccessLinks).set({ lastUsedAt: new Date() }).where(eq(projectAccessLinks.id, id));
}

// Returns the raw token alongside the row — the only moment it's ever
// available. The caller must show it to the owner immediately; it's
// unrecoverable afterwards since only tokenHash is persisted.
export async function createAccessLink(input: CreateAccessLinkInput) {
  const token = generateAccessToken();
  const [accessLink] = await db
    .insert(projectAccessLinks)
    .values({
      projectId: input.projectId,
      tokenHash: hashAccessToken(token),
      label: input.label,
      ...(input.canViewAllItems !== undefined ? { canViewAllItems: input.canViewAllItems } : {}),
      expiresAt: input.expiresAt,
    })
    .returning();
  return { accessLink, token };
}

// Idempotent: revoking an already-revoked link just re-sets the timestamp
// rather than erroring, so a slow double-click doesn't need special-casing.
export async function revokeAccessLink(id: string) {
  const [accessLink] = await db
    .update(projectAccessLinks)
    .set({ revokedAt: new Date() })
    .where(eq(projectAccessLinks.id, id))
    .returning();
  return accessLink;
}
