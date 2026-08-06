import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { projectAccessLinks, projects, workItemSearch, workItems } from "@/db/schema";
import { createAccessLink } from "@/lib/accessLinks/service";
import {
  createWorkItem,
  getWorkItem,
  listWorkItemsByProject,
  listWorkItemsByProjectAndAccessLink,
  updateWorkItem,
} from "./service";

describe("work item service", () => {
  const createdProjectIds: string[] = [];

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      // work_item_search and work_items both reference projects/work_items
      // with no ON DELETE CASCADE, so clean up in FK order.
      const items = await db
        .select({ id: workItems.id })
        .from(workItems)
        .where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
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

  it("creates a work item with a generated shortRef", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({
      projectId: project.id,
      title: "Login button broken",
      type: "bug",
    });
    expect(item.shortRef).toBe(`${project.code}-1`);
    expect(item.status).toBe("new");
    expect(item.clientImpact).toBe("annoying");
    expect(item.priority).toBe("medium");
  });

  it("round-trips through get and list", async () => {
    const project = await createTestProject();
    const created = await createWorkItem({
      projectId: project.id,
      title: "Add dark mode",
      type: "feature",
    });

    const fetched = await getWorkItem(created.id);
    expect(fetched?.id).toBe(created.id);

    const listed = await listWorkItemsByProject(project.id);
    expect(listed.map((item) => item.id)).toContain(created.id);
  });

  it("updates direct fields without touching status", async () => {
    const project = await createTestProject();
    const created = await createWorkItem({
      projectId: project.id,
      title: "Original title",
      type: "bug",
    });

    const updated = await updateWorkItem(created.id, { title: "Updated title" });
    expect(updated?.title).toBe("Updated title");
    expect(updated?.status).toBe("new");
  });

  it("returns undefined for a nonexistent work item", async () => {
    const fetched = await getWorkItem("00000000-0000-0000-0000-000000000000");
    expect(fetched).toBeUndefined();
  });

  it("listWorkItemsByProjectAndAccessLink only returns items submitted through that link", async () => {
    const project = await createTestProject();
    const { accessLink: linkA } = await createAccessLink({ projectId: project.id });
    const { accessLink: linkB } = await createAccessLink({ projectId: project.id });
    const viaA = await createWorkItem({
      projectId: project.id,
      title: "Reported via link A",
      type: "bug",
      accessLinkId: linkA.id,
    });
    await createWorkItem({
      projectId: project.id,
      title: "Reported via link B",
      type: "bug",
      accessLinkId: linkB.id,
    });
    await createWorkItem({
      projectId: project.id,
      title: "Reported with no link (owner-created)",
      type: "bug",
    });

    const scoped = await listWorkItemsByProjectAndAccessLink(project.id, linkA.id);
    expect(scoped.map((item) => item.id)).toEqual([viaA.id]);
  });
});
