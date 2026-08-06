import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { attachments, comments, projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { createWorkItem } from "@/lib/workItems/service";
import { createComment, listCommentsByWorkItem } from "./service";

describe("comments service", () => {
  const createdProjectIds: string[] = [];

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      // attachments.comment_id references comments, so attachments must go
      // first, then comments, then work_item_search, then work_items.
      await db.delete(attachments).where(eq(attachments.projectId, id));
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

  it("creates a comment and lists it back in order", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });

    const first = await createComment(
      { workItemId: item.id, body: "First comment" },
      { name: "Jordan Lee", type: "client" },
      project.id,
    );
    const second = await createComment(
      { workItemId: item.id, body: "Second comment" },
      { name: "Owner Name", type: "owner" },
      project.id,
    );

    expect(first.authorType).toBe("client");
    expect(second.authorType).toBe("owner");

    const listed = await listCommentsByWorkItem(item.id);
    expect(listed.map((c) => c.id)).toEqual([first.id, second.id]);
  });

  it("links pre-uploaded attachmentIds to the comment and the work item", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: project.id,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 10,
        storageKey: randomUUID(),
        uploadStatus: "complete",
      })
      .returning();

    const comment = await createComment(
      { workItemId: item.id, body: "See attached", attachmentIds: [attachment.id] },
      { name: "Jordan Lee", type: "client" },
      project.id,
    );

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.workItemId).toBe(item.id);
    expect(updated?.commentId).toBe(comment.id);
  });

  it("does not link an attachment from a different project", async () => {
    const project = await createTestProject();
    const other = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: other.id,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 10,
        storageKey: randomUUID(),
        uploadStatus: "complete",
      })
      .returning();

    await createComment(
      { workItemId: item.id, body: "See attached", attachmentIds: [attachment.id] },
      { name: "Jordan Lee", type: "client" },
      project.id,
    );

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.workItemId).toBeNull();
  });

  it("refreshes search to pick up a transcript that finished before the comment existed", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: project.id,
        kind: "audio",
        fileName: "voice-memo",
        contentType: "audio/webm",
        sizeBytes: 10,
        storageKey: randomUUID(),
        uploadStatus: "complete",
        transcriptStatus: "done",
        transcriptText: "a distinctive comment marker phrase wibblewobble",
      })
      .returning();

    await createComment(
      { workItemId: item.id, body: "Voice note attached", attachmentIds: [attachment.id] },
      { name: "Jordan Lee", type: "client" },
      project.id,
    );

    const [row] = await db.execute(
      sql`select search_vector @@ plainto_tsquery('english', 'wibblewobble') as matches from task_drop.work_item_search where work_item_id = ${item.id}`,
    );
    expect((row as { matches: boolean }).matches).toBe(true);
  });
});
