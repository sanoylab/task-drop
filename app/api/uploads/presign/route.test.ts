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

describe("POST /api/uploads/presign", () => {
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

  function postRequest(body: unknown) {
    return new Request("http://localhost/api/uploads/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("returns 400 for an invalid payload", async () => {
    await signInAsOwner();
    const response = await POST(postRequest({ fileName: "" }));
    expect(response.status).toBe(400);
  });

  it("returns 404 when there is no project access (e.g. unauthenticated)", async () => {
    const project = await createTestProject();
    const response = await POST(
      postRequest({
        projectId: project.id,
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 1024,
      }),
    );
    expect(response.status).toBe(404);
  });

  it("returns 400 for a file over the size limit", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await POST(
      postRequest({
        projectId: project.id,
        fileName: "huge.mp4",
        contentType: "video/mp4",
        sizeBytes: 26 * 1024 * 1024,
      }),
    );
    expect(response.status).toBe(400);
  });

  it("returns 400 for an executable content type", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await POST(
      postRequest({
        projectId: project.id,
        fileName: "installer.exe",
        contentType: "application/x-msdownload",
        sizeBytes: 1024,
      }),
    );
    expect(response.status).toBe(400);
  });

  it("creates a pending attachment and returns a presigned upload URL", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await POST(
      postRequest({
        projectId: project.id,
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 1024,
      }),
    );
    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.attachment.projectId).toBe(project.id);
    expect(body.attachment.workItemId).toBeNull();
    expect(body.attachment.kind).toBe("image");
    expect(body.attachment.uploadStatus).toBe("pending");
    expect(typeof body.uploadUrl).toBe("string");
    expect(body.uploadUrl).toContain(body.attachment.storageKey);
  });
});
