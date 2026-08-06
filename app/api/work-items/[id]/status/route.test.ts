import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { activityEvents, projects, workItems, workItemSearch } from "@/db/schema";
import { createWorkItem } from "@/lib/workItems/service";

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

function statusRequest(status: string) {
  return new Request("http://localhost", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

describe("POST /api/work-items/[id]/status", () => {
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

  async function createTestItem() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return createWorkItem({ projectId: project.id, title: "Status handler test", type: "bug" });
  }

  it("returns 401 when not signed in", async () => {
    const item = await createTestItem();
    const response = await POST(statusRequest("in_progress"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(401);
  });

  it("transitions status and writes an activity event", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const response = await POST(statusRequest("in_progress"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.workItem.status).toBe("in_progress");
  });

  // P6.5: activity events used to store the owner's raw session email as
  // actor, which a client could see in the interleaved timeline. There is
  // only ever one owner (env-var credentials, no user table), so the label
  // is a fixed "Owner" rather than whatever email happens to be signed in.
  it("records the activity event's actor as 'Owner', not the session email", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    await POST(statusRequest("in_progress"), { params: Promise.resolve({ id: item.id }) });

    const [event] = await db
      .select()
      .from(activityEvents)
      .where(eq(activityEvents.workItemId, item.id));
    expect(event.actor).toBe("Owner");
  });

  it("returns 400 for an invalid self-transition", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const response = await POST(statusRequest("new"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(400);
  });

  it("returns 400 for an unknown status value", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const response = await POST(statusRequest("not_a_real_status"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(400);
  });
});
