import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { attachments, projects } from "@/db/schema";
import { GET } from "./route";

function getRequest(authHeader?: string) {
  return new Request("http://localhost/api/uploads/cleanup", {
    headers: authHeader ? { authorization: authHeader } : undefined,
  });
}

describe("GET /api/uploads/cleanup", () => {
  const createdProjectIds: string[] = [];

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(attachments).where(eq(attachments.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 2).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  it("returns 401 without a matching CRON_SECRET", async () => {
    const original = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "the-real-secret";
    try {
      const response = await GET(getRequest("Bearer wrong-secret"));
      expect(response.status).toBe(401);
    } finally {
      process.env.CRON_SECRET = original;
    }
  });

  it("returns 401 when CRON_SECRET is unset, even with a header", async () => {
    const original = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    try {
      const response = await GET(getRequest("Bearer anything"));
      expect(response.status).toBe(401);
    } finally {
      process.env.CRON_SECRET = original;
    }
  });

  it("soft-deletes attachments stuck pending for more than 24h, leaves recent ones alone", async () => {
    const original = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "the-real-secret";
    try {
      const project = await createTestProject();
      const staleCreatedAt = new Date(Date.now() - 25 * 60 * 60 * 1000);
      const [stale] = await db
        .insert(attachments)
        .values({
          projectId: project.id,
          kind: "image",
          fileName: "stale.png",
          contentType: "image/png",
          sizeBytes: 1024,
          storageKey: randomUUID(),
          uploadStatus: "pending",
          createdAt: staleCreatedAt,
        })
        .returning();
      const [fresh] = await db
        .insert(attachments)
        .values({
          projectId: project.id,
          kind: "image",
          fileName: "fresh.png",
          contentType: "image/png",
          sizeBytes: 1024,
          storageKey: randomUUID(),
          uploadStatus: "pending",
        })
        .returning();

      const response = await GET(getRequest("Bearer the-real-secret"));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.deletedCount).toBeGreaterThanOrEqual(1);

      const [staleRow] = await db.select().from(attachments).where(eq(attachments.id, stale.id));
      expect(staleRow.deletedAt).not.toBeNull();

      const [freshRow] = await db.select().from(attachments).where(eq(attachments.id, fresh.id));
      expect(freshRow.deletedAt).toBeNull();
    } finally {
      process.env.CRON_SECRET = original;
    }
  });
});
