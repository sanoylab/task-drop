import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { projects, workItems, workItemSearch } from "@/db/schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET, POST } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

describe("/api/projects/[id]/work-items", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 2).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  function postRequest(body: unknown) {
    return new Request("http://localhost/api/projects/x/work-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("GET returns 401 when not signed in", async () => {
    const project = await createTestProject();
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(401);
  });

  it("POST creates a work item and GET lists it", async () => {
    await signInAsOwner();
    const project = await createTestProject();

    const createResponse = await POST(postRequest({ title: "Handler test item", type: "bug" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.workItem.shortRef).toBe(`${project.code}-1`);

    const listResponse = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id }),
    });
    const listed = await listResponse.json();
    expect(listed.workItems.map((item: { id: string }) => item.id)).toContain(created.workItem.id);
  });

  it("POST returns 400 for an invalid payload", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await POST(postRequest({ title: "" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(400);
  });
});
