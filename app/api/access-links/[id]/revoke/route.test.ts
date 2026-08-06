import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { createAccessLink } from "@/lib/accessLinks/service";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { POST } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function postRequest(params: { id: string }) {
  return POST(new Request("http://localhost", { method: "POST" }), { params: Promise.resolve(params) });
}

describe("POST /api/access-links/[id]/revoke", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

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
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  it("returns 401 without an owner session", async () => {
    const response = await postRequest({ id: randomUUID() });
    expect(response.status).toBe(401);
  });

  it("returns 404 for a nonexistent access link", async () => {
    await signInAsOwner();
    const response = await postRequest({ id: randomUUID() });
    expect(response.status).toBe(404);
  });

  it("revokes an access link", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });

    const response = await postRequest({ id: accessLink.id });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.accessLink.revokedAt).not.toBeNull();
  });
});
