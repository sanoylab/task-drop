import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachments, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { cookieStore } from "@/lib/test-support/cookie-store";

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

function postRequest(params: { id: string }) {
  return POST(new Request("http://localhost", { method: "POST" }), { params: Promise.resolve(params) });
}

describe("POST /api/attachments/[id]/transcribe", () => {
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
      .values({ name: `Handler Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  async function createAttachment(projectId: string, overrides: Partial<typeof attachments.$inferInsert> = {}) {
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId,
        kind: "audio",
        fileName: "voice-memo",
        contentType: "audio/webm",
        sizeBytes: 1234,
        storageKey: randomUUID(),
        uploadStatus: "complete",
        ...overrides,
      })
      .returning();
    return attachment;
  }

  it("returns 404 for a nonexistent attachment", async () => {
    await signInAsOwner();
    const response = await postRequest({ id: randomUUID() });
    expect(response.status).toBe(404);
  });

  it("returns 404 when there is no project access", async () => {
    const project = await createTestProject();
    const attachment = await createAttachment(project.id);
    const response = await postRequest({ id: attachment.id });
    expect(response.status).toBe(404);
  });

  it("returns 400 for a non-audio attachment", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const attachment = await createAttachment(project.id, { kind: "image", contentType: "image/png" });
    const response = await postRequest({ id: attachment.id });
    expect(response.status).toBe(400);
  });

  it("returns 400 when the upload hasn't completed yet", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const attachment = await createAttachment(project.id, { uploadStatus: "pending" });
    const response = await postRequest({ id: attachment.id });
    expect(response.status).toBe(400);
  });

  it("runs the (no-op) provider and settles on transcriptStatus=failed, without crashing", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const attachment = await createAttachment(project.id);

    const response = await postRequest({ id: attachment.id });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.attachment.transcriptStatus).toBe("failed");

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.transcriptStatus).toBe("failed");
  });
});
