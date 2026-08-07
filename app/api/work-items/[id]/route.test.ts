import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { attachments, comments, projects, workItems, workItemSearch } from "@/db/schema";
import { createWorkItem } from "@/lib/workItems/service";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET, PATCH } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

describe("/api/work-items/[id]", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(attachments).where(eq(attachments.projectId, id));
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(comments).where(eq(comments.workItemId, item.id));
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
    return createWorkItem({ projectId: project.id, title: "Original title", type: "bug" });
  }

  // 404, not 401: GET is dual-role now (the client's request detail panel
  // reads it), and requireProjectAccess-gated routes answer "Not found" so the
  // response never confirms an item exists to someone with no access. PATCH
  // below is still owner-only and still 401s.
  it("GET returns 404 when not signed in", async () => {
    const item = await createTestItem();
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(404);
  });

  it("GET returns 404 for a nonexistent item", async () => {
    await signInAsOwner();
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }),
    });
    expect(response.status).toBe(404);
  });

  it("GET returns the work item when signed in", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: item.id }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.workItem.id).toBe(item.id);
  });

  it("GET includes the item's own attachments but excludes comment attachments", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const [ownAttachment] = await db
      .insert(attachments)
      .values({
        projectId: item.projectId,
        workItemId: item.id,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 10,
        storageKey: randomUUID(),
        uploadStatus: "complete",
      })
      .returning();
    const [comment] = await db
      .insert(comments)
      .values({ workItemId: item.id, authorName: "Owner", authorType: "owner", body: "hi" })
      .returning();
    await db.insert(attachments).values({
      projectId: item.projectId,
      workItemId: item.id,
      commentId: comment.id,
      kind: "image",
      fileName: "comment-screenshot.png",
      contentType: "image/png",
      sizeBytes: 10,
      storageKey: randomUUID(),
      uploadStatus: "complete",
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: item.id }),
    });

    const body = await response.json();
    expect(body.attachments.map((a: { id: string }) => a.id)).toEqual([ownAttachment.id]);
  });

  it("PATCH updates fields without touching status", async () => {
    await signInAsOwner();
    const item = await createTestItem();
    const response = await PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated via handler" }),
      }),
      { params: Promise.resolve({ id: item.id }) },
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.workItem.title).toBe("Updated via handler");
    expect(body.workItem.status).toBe("new");
  });
});
