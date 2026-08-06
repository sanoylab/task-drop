import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { createWorkItem } from "@/lib/workItems/service";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function getRequest(query: string) {
  return GET(new Request(`http://localhost/api/work-items/export${query}`));
}

describe("GET /api/work-items/export", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      await db.delete(workItems).where(eq(workItems.projectId, id));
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
    const response = await getRequest("?format=csv");
    expect(response.status).toBe(401);
  });

  it("returns 400 for a missing/invalid format", async () => {
    await signInAsOwner();
    const response = await getRequest("");
    expect(response.status).toBe(400);
  });

  it("returns 400 for an invalid filter value", async () => {
    await signInAsOwner();
    const response = await getRequest("?format=csv&type=not-a-real-type");
    expect(response.status).toBe(400);
  });

  it("returns a CSV attachment scoped to the current filters", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "A bug", type: "bug" });
    await createWorkItem({ projectId: project.id, title: "A feature", type: "feature" });

    const response = await getRequest(`?format=csv&projectId=${project.id}&type=bug`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain('filename="task-drop-export.csv"');
    const body = await response.text();
    expect(body).toContain(item.shortRef);
    expect(body).not.toContain("A feature");
  });

  it("returns markdown when format=md", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    await createWorkItem({ projectId: project.id, title: "A bug", type: "bug" });

    const response = await getRequest(`?format=md&projectId=${project.id}`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    const body = await response.text();
    expect(body).toContain("## ");
    expect(body).toContain("A bug");
  });
});
