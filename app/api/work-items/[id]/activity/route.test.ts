import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activityEvents, projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { createWorkItem } from "@/lib/workItems/service";
import { transitionWorkItemStatus } from "@/lib/workItems/transitions";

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

function getRequest(id: string) {
  return GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });
}

describe("GET /api/work-items/[id]/activity", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(activityEvents).where(eq(activityEvents.workItemId, item.id));
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      }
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

  // 404, not 401 — see the note in ../route.test.ts. Per-item scoping for
  // anonymous clients is covered in ../client-access.test.ts.
  it("returns 404 without any session", async () => {
    const response = await getRequest(randomUUID());
    expect(response.status).toBe(404);
  });

  it("lists activity events for an item in order", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    await transitionWorkItemStatus(item.id, "in_progress", "owner@example.com");

    const response = await getRequest(item.id);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events.length).toBeGreaterThan(0);
    expect(body.events.at(-1).toValue).toBe("in_progress");
  });
});
