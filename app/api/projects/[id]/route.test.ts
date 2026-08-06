import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { PATCH } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function patchRequest(body: unknown) {
  return new Request("http://localhost/api/projects/x", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/projects/[id]", () => {
  const createdIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdIds.length) {
      const id = createdIds.pop();
      if (id) await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 2).toUpperCase()}` })
      .returning();
    createdIds.push(project.id);
    return project;
  }

  it("returns 401 when not signed in", async () => {
    const project = await createTestProject();
    const response = await PATCH(patchRequest({ archived: true }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(401);
  });

  it("returns 404 for a nonexistent project", async () => {
    await signInAsOwner();
    const response = await PATCH(patchRequest({ archived: true }), {
      params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }),
    });
    expect(response.status).toBe(404);
  });

  it("archives a project when signed in", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await PATCH(patchRequest({ archived: true }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.project.archivedAt).not.toBeNull();
  });
});
