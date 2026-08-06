import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import {
  activityEvents,
  projectAccessLinks,
  projects,
  workItemSearch,
  workItems,
} from "@/db/schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET, DELETE } = await import("./route");
const { POST: RESTORE } = await import("./restore/route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");
const { createProject, getProject } = await import("@/lib/projects/service");
const { createWorkItem, getWorkItem, listWorkItemsForBoard } = await import("@/lib/workItems/service");
const { createAccessLink } = await import("@/lib/accessLinks/service");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("project delete / restore", () => {
  const createdIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  // These tests create real rows, so teardown has to unwind the foreign keys
  // in order: search rows and activity hang off work items, work items and
  // access links hang off the project.
  afterEach(async () => {
    while (createdIds.length) {
      const id = createdIds.pop()!;
      const items = await db.query.workItems.findMany({ where: eq(workItems.projectId, id) });
      for (const item of items) {
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
        await db.delete(activityEvents).where(eq(activityEvents.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
      await db.delete(projectAccessLinks).where(eq(projectAccessLinks.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function makeProject(name = `Test ${randomUUID().slice(0, 8)}`) {
    await signInAsOwner();
    const project = await createProject({ name });
    createdIds.push(project.id);
    return project;
  }

  it("requires an owner session to delete", async () => {
    const project = await makeProject();
    cookieStore.clear();
    const response = await DELETE(new Request("http://test"), params(project.id));
    expect(response.status).toBe(401);
  });

  it("requires an owner session to restore", async () => {
    const project = await makeProject();
    cookieStore.clear();
    const response = await RESTORE(new Request("http://test", { method: "POST" }), params(project.id));
    expect(response.status).toBe(401);
  });

  it("soft-deletes rather than removing the row", async () => {
    const project = await makeProject();

    const response = await DELETE(new Request("http://test"), params(project.id));
    expect(response.status).toBe(200);

    // Gone from every read path the app uses...
    expect(await getProject(project.id)).toBeUndefined();

    // ...but the row is still there, which is what makes undo possible and
    // satisfies CLAUDE.md's no-hard-deletes rule.
    const row = await db.query.projects.findFirst({ where: eq(projects.id, project.id) });
    expect(row).toBeDefined();
    expect(row?.deletedAt).not.toBeNull();
  });

  it("restores a deleted project", async () => {
    const project = await makeProject();
    await DELETE(new Request("http://test"), params(project.id));
    expect(await getProject(project.id)).toBeUndefined();

    const response = await RESTORE(new Request("http://test", { method: "POST" }), params(project.id));
    expect(response.status).toBe(200);

    const restored = await getProject(project.id);
    expect(restored?.id).toBe(project.id);
    expect(restored?.deletedAt).toBeNull();
  });

  it("404s when deleting a project that is already deleted", async () => {
    const project = await makeProject();
    await DELETE(new Request("http://test"), params(project.id));

    const second = await DELETE(new Request("http://test"), params(project.id));
    expect(second.status).toBe(404);
  });

  it("404s for an unknown project id", async () => {
    await signInAsOwner();
    const response = await DELETE(new Request("http://test"), params(randomUUID()));
    expect(response.status).toBe(404);
  });

  it("reports zero impact for an empty project", async () => {
    const project = await makeProject();
    const response = await GET(new Request("http://test"), params(project.id));
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.project.id).toBe(project.id);
    expect(body.impact).toEqual({ workItems: 0, accessLinks: 0 });
  });

  // The bug this suite exists to prevent: deleting a project marked only the
  // project row, so its work items stayed live and kept showing on the board.
  it("cascades the soft delete to the project's work items", async () => {
    const project = await makeProject();
    const item = await createWorkItem({
      projectId: project.id,
      title: "Should vanish with its project",
      type: "bug",
      clientImpact: "annoying",
    });

    expect(await getWorkItem(item.id)).toBeDefined();

    await DELETE(new Request("http://test"), params(project.id));

    // Gone from every read path...
    expect(await getWorkItem(item.id)).toBeUndefined();
    // ...and, specifically, gone from the owner board.
    const board = await listWorkItemsForBoard({});
    expect(board.map((row) => row.id)).not.toContain(item.id);

    // Still a soft delete: the row survives so undo can work.
    const row = await db.query.workItems.findFirst({ where: eq(workItems.id, item.id) });
    expect(row?.deletedAt).not.toBeNull();
  });

  it("brings the work items back on restore", async () => {
    const project = await makeProject();
    const item = await createWorkItem({
      projectId: project.id,
      title: "Comes back with its project",
      type: "bug",
      clientImpact: "annoying",
    });

    await DELETE(new Request("http://test"), params(project.id));
    await RESTORE(new Request("http://test", { method: "POST" }), params(project.id));

    expect(await getWorkItem(item.id)).toBeDefined();
    const board = await listWorkItemsForBoard({});
    expect(board.map((row) => row.id)).toContain(item.id);
  });

  // Restore must put back what *this* delete removed — not resurrect items the
  // owner had already deleted individually beforehand.
  it("leaves independently deleted items deleted after a restore", async () => {
    const project = await makeProject();
    const kept = await createWorkItem({
      projectId: project.id,
      title: "Live at delete time",
      type: "bug",
      clientImpact: "annoying",
    });
    const alreadyGone = await createWorkItem({
      projectId: project.id,
      title: "Deleted earlier by hand",
      type: "bug",
      clientImpact: "annoying",
    });

    await db
      .update(workItems)
      .set({ deletedAt: new Date("2020-01-01T00:00:00.000Z") })
      .where(eq(workItems.id, alreadyGone.id));

    await DELETE(new Request("http://test"), params(project.id));
    await RESTORE(new Request("http://test", { method: "POST" }), params(project.id));

    expect(await getWorkItem(kept.id)).toBeDefined();
    expect(await getWorkItem(alreadyGone.id)).toBeUndefined();
  });

  // The dialog tells the owner how much they are about to break, so the counts
  // have to be right. A naive join across both tables multiplies the two
  // counts together — this is the case that catches it.
  it("counts work items and access links independently, not as a cross join", async () => {
    const project = await makeProject();

    await createWorkItem({ projectId: project.id, title: "One", type: "bug", clientImpact: "annoying" });
    await createWorkItem({ projectId: project.id, title: "Two", type: "bug", clientImpact: "annoying" });
    await createWorkItem({ projectId: project.id, title: "Three", type: "bug", clientImpact: "annoying" });
    await createAccessLink({ projectId: project.id, label: "A" });
    await createAccessLink({ projectId: project.id, label: "B" });

    const response = await GET(new Request("http://test"), params(project.id));
    const body = await response.json();

    // Not 6 (3 × 2), which is what an unguarded join would report.
    expect(body.impact).toEqual({ workItems: 3, accessLinks: 2 });
  });
});
