import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";

// getOwnerSession()/getClientSession() (called by requireProjectAccess) read
// next/headers' cookies(), which only works inside a live Next.js request
// context. Mocking it lets this run as a plain unit test instead of
// requiring a running server.
const cookieStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { requireProjectAccess } = await import("./access");
const { issueOwnerSessionToken, issueClientSessionToken, OWNER_SESSION_COOKIE, CLIENT_SESSION_COOKIE } = await import(
  "./session"
);
const { createAccessLink } = await import("@/lib/accessLinks/service");

describe("requireProjectAccess", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => {
    cookieStore.clear();
  });

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(projectAccessLinks).where(eq(projectAccessLinks.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  it("grants owner access when a valid owner session cookie is present", async () => {
    const token = await issueOwnerSessionToken("owner@example.com");
    cookieStore.set(OWNER_SESSION_COOKIE, token);

    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toEqual({ role: "owner" });
  });

  it("denies access with no session cookie at all", async () => {
    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toBeNull();
  });

  it("denies access with a garbage owner session cookie", async () => {
    cookieStore.set(OWNER_SESSION_COOKIE, "not-a-real-token");
    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toBeNull();
  });

  it("grants client access for a valid access-link cookie matching the requested project", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id, canViewAllItems: false });
    const token = await issueClientSessionToken(accessLink.id);
    cookieStore.set(CLIENT_SESSION_COOKIE, token);

    const grant = await requireProjectAccess(project.id);
    expect(grant).toEqual({ role: "client", accessLinkId: accessLink.id, canViewAllItems: false });
  });

  it("denies client access when the cookie's access link is for a different project", async () => {
    const project = await createTestProject();
    const otherProject = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    const token = await issueClientSessionToken(accessLink.id);
    cookieStore.set(CLIENT_SESSION_COOKIE, token);

    const grant = await requireProjectAccess(otherProject.id);
    expect(grant).toBeNull();
  });

  it("denies client access once the access link has been revoked", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    const token = await issueClientSessionToken(accessLink.id);
    cookieStore.set(CLIENT_SESSION_COOKIE, token);

    await db
      .update(projectAccessLinks)
      .set({ revokedAt: new Date() })
      .where(eq(projectAccessLinks.id, accessLink.id));

    const grant = await requireProjectAccess(project.id);
    expect(grant).toBeNull();
  });

  it("denies client access once the access link has expired", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    const token = await issueClientSessionToken(accessLink.id);
    cookieStore.set(CLIENT_SESSION_COOKIE, token);

    await db
      .update(projectAccessLinks)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(projectAccessLinks.id, accessLink.id));

    const grant = await requireProjectAccess(project.id);
    expect(grant).toBeNull();
  });

  it("denies client access for a garbage client session cookie", async () => {
    const project = await createTestProject();
    cookieStore.set(CLIENT_SESSION_COOKIE, "not-a-real-token");
    const grant = await requireProjectAccess(project.id);
    expect(grant).toBeNull();
  });

  it("denies client access when the access link no longer exists", async () => {
    const project = await createTestProject();
    const token = await issueClientSessionToken(randomUUID());
    cookieStore.set(CLIENT_SESSION_COOKIE, token);
    const grant = await requireProjectAccess(project.id);
    expect(grant).toBeNull();
  });
});
