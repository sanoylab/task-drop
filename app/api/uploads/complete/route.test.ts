import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { attachments, projects } from "@/db/schema";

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

describe("POST /api/uploads/complete", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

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

  async function createPendingAttachment(projectId: string) {
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 1024,
        storageKey: randomUUID(),
        uploadStatus: "pending",
      })
      .returning();
    return attachment;
  }

  function postRequest(body: unknown) {
    return new Request("http://localhost/api/uploads/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("returns 400 for an invalid payload", async () => {
    await signInAsOwner();
    const response = await POST(postRequest({}));
    expect(response.status).toBe(400);
  });

  it("returns 404 for a nonexistent attachment", async () => {
    await signInAsOwner();
    const response = await POST(postRequest({ id: randomUUID() }));
    expect(response.status).toBe(404);
  });

  it("returns 404 when there is no project access", async () => {
    const project = await createTestProject();
    const attachment = await createPendingAttachment(project.id);
    const response = await POST(postRequest({ id: attachment.id }));
    expect(response.status).toBe(404);
  });

  it("marks the attachment complete and records dimensions", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const attachment = await createPendingAttachment(project.id);

    const response = await POST(postRequest({ id: attachment.id, width: 800, height: 600 }));
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.attachment.uploadStatus).toBe("complete");
    expect(body.attachment.width).toBe(800);
    expect(body.attachment.height).toBe(600);
  });
});
