import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { attachments, comments, projectAccessLinks, projects, workItemSearch, workItems } from "@/db/schema";
import { createAccessLink } from "@/lib/accessLinks/service";
import { createComment } from "@/lib/comments/service";
import {
  createWorkItem,
  getWorkItem,
  listWorkItemsByProject,
  listWorkItemsByProjectAndAccessLink,
  listWorkItemsForBoard,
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
        await db.delete(comments).where(eq(comments.workItemId, item.id));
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

  it("links pre-uploaded attachmentIds, scoped to the project and only if still unlinked", async () => {
    const project = await createTestProject();
    const other = await createTestProject();

    async function makeAttachment(projectId: string) {
      const [attachment] = await db
        .insert(attachments)
        .values({
          projectId,
          kind: "image",
          fileName: "screenshot.png",
          contentType: "image/png",
          sizeBytes: 100,
          storageKey: randomUUID(),
          uploadStatus: "complete",
        })
        .returning();
      return attachment;
    }

    const ownAttachment = await makeAttachment(project.id);
    const otherProjectAttachment = await makeAttachment(other.id);
    const alreadyLinked = await makeAttachment(project.id);
    const priorItem = await createWorkItem({ projectId: project.id, title: "Prior item", type: "bug" });
    await db.update(attachments).set({ workItemId: priorItem.id }).where(eq(attachments.id, alreadyLinked.id));

    const item = await createWorkItem({
      projectId: project.id,
      title: "With attachments",
      type: "bug",
      attachmentIds: [ownAttachment.id, otherProjectAttachment.id, alreadyLinked.id],
    });

    const updatedOwn = await db.query.attachments.findFirst({ where: eq(attachments.id, ownAttachment.id) });
    expect(updatedOwn?.workItemId).toBe(item.id);

    const updatedOther = await db.query.attachments.findFirst({ where: eq(attachments.id, otherProjectAttachment.id) });
    expect(updatedOther?.workItemId).toBeNull();

    const updatedAlreadyLinked = await db.query.attachments.findFirst({ where: eq(attachments.id, alreadyLinked.id) });
    expect(updatedAlreadyLinked?.workItemId).not.toBe(item.id);

    await db.delete(attachments).where(eq(attachments.projectId, other.id));
    await db.delete(attachments).where(eq(attachments.projectId, project.id));
  });

  it("refreshes search to pick up a transcript that finished before the item existed", async () => {
    const project = await createTestProject();
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: project.id,
        kind: "audio",
        fileName: "voice-memo",
        contentType: "audio/webm",
        sizeBytes: 100,
        storageKey: randomUUID(),
        uploadStatus: "complete",
        transcriptStatus: "done",
        transcriptText: "a very distinctive marker phrase xyzzyplugh",
      })
      .returning();

    const item = await createWorkItem({
      projectId: project.id,
      title: "Voice memo report",
      type: "bug",
      attachmentIds: [attachment.id],
    });

    const [row] = await db.execute(
      sql`select search_vector @@ plainto_tsquery('english', 'xyzzyplugh') as matches from task_drop.work_item_search where work_item_id = ${item.id}`,
    );
    expect((row as { matches: boolean }).matches).toBe(true);

    await db.delete(attachments).where(eq(attachments.id, attachment.id));
  });

  describe("listWorkItemsForBoard", () => {
    it("filters by project, type, and clientImpact", async () => {
      const project = await createTestProject();
      const other = await createTestProject();
      const bug = await createWorkItem({ projectId: project.id, title: "A bug", type: "bug", clientImpact: "blocking" });
      const feature = await createWorkItem({ projectId: project.id, title: "A feature", type: "feature" });
      await createWorkItem({ projectId: other.id, title: "Other project bug", type: "bug" });

      expect((await listWorkItemsForBoard({ projectId: project.id })).map((i) => i.id).sort()).toEqual(
        [bug.id, feature.id].sort(),
      );
      expect((await listWorkItemsForBoard({ type: "bug", projectId: project.id })).map((i) => i.id)).toEqual([bug.id]);
      expect((await listWorkItemsForBoard({ clientImpact: "blocking" })).map((i) => i.id)).toContain(bug.id);
    });

    it("filters by submitter name or email, case-insensitively and partially", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({
        projectId: project.id,
        title: "Item",
        type: "bug",
        submittedByName: "Jordan Lee",
        submittedByEmail: "jordan@example.com",
      });
      await createWorkItem({ projectId: project.id, title: "Other", type: "bug", submittedByName: "Alex Kim" });

      expect((await listWorkItemsForBoard({ submitter: "jordan" })).map((i) => i.id)).toContain(item.id);
      expect((await listWorkItemsForBoard({ submitter: "EXAMPLE.COM" })).map((i) => i.id)).toContain(item.id);
      expect((await listWorkItemsForBoard({ submitter: "nonexistent" })).map((i) => i.id)).not.toContain(item.id);
    });

    it("filters by hasAttachments", async () => {
      const project = await createTestProject();
      const withAttachment = await createWorkItem({ projectId: project.id, title: "Has attachment", type: "bug" });
      const without = await createWorkItem({ projectId: project.id, title: "No attachment", type: "bug" });
      const [attachment] = await db
        .insert(attachments)
        .values({
          projectId: project.id,
          workItemId: withAttachment.id,
          kind: "image",
          fileName: "screenshot.png",
          contentType: "image/png",
          sizeBytes: 10,
          storageKey: randomUUID(),
          uploadStatus: "complete",
        })
        .returning();

      const results = await listWorkItemsForBoard({ hasAttachments: true, projectId: project.id });
      expect(results.map((i) => i.id)).toEqual([withAttachment.id]);
      expect(results.map((i) => i.id)).not.toContain(without.id);

      await db.delete(attachments).where(eq(attachments.id, attachment.id));
    });

    it("filters by free-text search across title and description", async () => {
      const project = await createTestProject();
      const match = await createWorkItem({
        projectId: project.id,
        title: "Checkout button broken",
        description: "Nothing happens on click",
        type: "bug",
      });
      await createWorkItem({ projectId: project.id, title: "Unrelated item", type: "bug" });

      expect((await listWorkItemsForBoard({ search: "checkout", projectId: project.id })).map((i) => i.id)).toEqual([
        match.id,
      ]);
      expect((await listWorkItemsForBoard({ search: "nothing happens", projectId: project.id })).map((i) => i.id)).toEqual([
        match.id,
      ]);
    });

    it("returns everything (minus soft-deleted) with no filters", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
      const results = await listWorkItemsForBoard({});
      expect(results.map((i) => i.id)).toContain(item.id);
    });

    // SPEC.md/PLAN.md's P5.6 requirement specifically: search must also
    // cover comment bodies and attachment transcripts, not just the work
    // item's own title/description — the whole reason it's wired to
    // work_item_search (P1.6's maintained table + triggers) instead of a
    // plain ILIKE.
    it("matches a comment body, not just the item's own title/description", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({ projectId: project.id, title: "Generic title", type: "bug" });
      const other = await createWorkItem({ projectId: project.id, title: "Another item", type: "bug" });
      await createComment(
        { workItemId: item.id, body: "the frobnicator widget is misaligned" },
        { name: "Owner", type: "owner" },
        project.id,
      );

      const results = await listWorkItemsForBoard({ search: "frobnicator", projectId: project.id });
      expect(results.map((i) => i.id)).toEqual([item.id]);
      expect(results.map((i) => i.id)).not.toContain(other.id);
    });

    it("matches a completed voice memo transcript", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({ projectId: project.id, title: "Generic title", type: "bug" });
      const [attachment] = await db
        .insert(attachments)
        .values({
          projectId: project.id,
          workItemId: item.id,
          kind: "audio",
          fileName: "voice-memo",
          contentType: "audio/webm",
          sizeBytes: 10,
          storageKey: randomUUID(),
          uploadStatus: "complete",
          transcriptStatus: "done",
          transcriptText: "the sprocket assembly keeps jamming",
        })
        .returning();

      const results = await listWorkItemsForBoard({ search: "sprocket", projectId: project.id });
      expect(results.map((i) => i.id)).toEqual([item.id]);

      await db.delete(attachments).where(eq(attachments.id, attachment.id));
    });
  });
});
