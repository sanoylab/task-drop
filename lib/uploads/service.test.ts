import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { attachments, comments, projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { createWorkItem } from "@/lib/workItems/service";
import { listAttachmentsByCommentIds, listAttachmentsByWorkItem } from "./service";

describe("listAttachmentsByWorkItem / listAttachmentsByCommentIds", () => {
  const createdProjectIds: string[] = [];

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

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  async function makeAttachment(projectId: string, overrides: Partial<typeof attachments.$inferInsert> = {}) {
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 10,
        storageKey: randomUUID(),
        uploadStatus: "complete",
        ...overrides,
      })
      .returning();
    return attachment;
  }

  it("listAttachmentsByWorkItem excludes attachments linked to a comment", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const [comment] = await db
      .insert(comments)
      .values({ workItemId: item.id, authorName: "Owner", authorType: "owner", body: "hi" })
      .returning();

    const topLevel = await makeAttachment(project.id, { workItemId: item.id });
    await makeAttachment(project.id, { workItemId: item.id, commentId: comment.id });

    const listed = await listAttachmentsByWorkItem(item.id);
    expect(listed.map((a) => a.id)).toEqual([topLevel.id]);
  });

  it("listAttachmentsByCommentIds returns attachments for the given comments only", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const [commentA] = await db
      .insert(comments)
      .values({ workItemId: item.id, authorName: "Owner", authorType: "owner", body: "a" })
      .returning();
    const [commentB] = await db
      .insert(comments)
      .values({ workItemId: item.id, authorName: "Owner", authorType: "owner", body: "b" })
      .returning();

    const attachmentA = await makeAttachment(project.id, { workItemId: item.id, commentId: commentA.id });
    await makeAttachment(project.id, { workItemId: item.id, commentId: commentB.id });

    const listed = await listAttachmentsByCommentIds([commentA.id]);
    expect(listed.map((a) => a.id)).toEqual([attachmentA.id]);
  });

  it("listAttachmentsByCommentIds returns an empty array for an empty input without querying", async () => {
    expect(await listAttachmentsByCommentIds([])).toEqual([]);
  });
});
