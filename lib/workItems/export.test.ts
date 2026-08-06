import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { attachments, comments, projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { createWorkItem } from "./service";
import { buildExportRows, toCsv, toMarkdown } from "./export";

describe("lib/workItems/export", () => {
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

  async function makeAttachment(
    projectId: string,
    overrides: Partial<typeof attachments.$inferInsert> = {},
  ) {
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

  describe("buildExportRows", () => {
    it("returns an empty array when no items match the filters", async () => {
      const project = await createTestProject();
      const rows = await buildExportRows({ projectId: project.id }, "http://localhost:3000");
      expect(rows).toEqual([]);
    });

    it("includes the item's own attachment as a download link, excludes comment attachments", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({
        projectId: project.id,
        title: "Broken button",
        type: "bug",
        submittedByEmail: "jordan@example.com",
      });
      const ownAttachment = await makeAttachment(project.id, { workItemId: item.id });
      const [comment] = await db
        .insert(comments)
        .values({ workItemId: item.id, authorName: "Owner", authorType: "owner", body: "hi" })
        .returning();
      await makeAttachment(project.id, { workItemId: item.id, commentId: comment.id });

      const rows = await buildExportRows({ projectId: project.id }, "http://localhost:3000");

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        shortRef: item.shortRef,
        title: "Broken button",
        submittedByEmail: "jordan@example.com",
      });
      expect(rows[0].attachmentUrls).toEqual([
        `http://localhost:3000/api/attachments/${ownAttachment.id}/download`,
      ]);
    });

    it("excludes attachments still pending upload", async () => {
      const project = await createTestProject();
      const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
      await makeAttachment(project.id, { workItemId: item.id, uploadStatus: "pending" });

      const rows = await buildExportRows({ projectId: project.id }, "http://localhost:3000");

      expect(rows[0].attachmentUrls).toEqual([]);
    });
  });

  describe("toCsv", () => {
    it("quotes fields containing commas or quotes", () => {
      const csv = toCsv([
        {
          shortRef: "ABC-1",
          title: 'Says "hello", world',
          type: "Bug",
          status: "New",
          clientImpact: "Blocking",
          submittedByName: null,
          submittedByEmail: null,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          closedAt: null,
          description: null,
          attachmentUrls: [],
        },
      ]);

      const lines = csv.trim().split("\r\n");
      expect(lines[0]).toBe("Ref,Title,Type,Status,Impact,Submitted by,Email,Created,Closed,Description,Attachments");
      expect(lines[1]).toContain('"Says ""hello"", world"');
    });
  });

  describe("toMarkdown", () => {
    it("renders a heading per item with attachment links", () => {
      const md = toMarkdown([
        {
          shortRef: "ABC-1",
          title: "Broken button",
          type: "Bug",
          status: "New",
          clientImpact: "Blocking",
          submittedByName: "Jordan",
          submittedByEmail: "jordan@example.com",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          closedAt: null,
          description: "It doesn't work on mobile.",
          attachmentUrls: ["http://localhost:3000/api/attachments/abc/download"],
        },
      ]);

      expect(md).toContain("## ABC-1: Broken button");
      expect(md).toContain("Jordan (jordan@example.com)");
      expect(md).toContain("It doesn't work on mobile.");
      expect(md).toContain("- http://localhost:3000/api/attachments/abc/download");
    });

    it("returns a fallback message for an empty result set", () => {
      expect(toMarkdown([])).toBe("No items match these filters.\n");
    });
  });
});
