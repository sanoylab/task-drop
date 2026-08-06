// Exercises the redirect against real S3-compatible storage; the postgres
// driver's equivalent path is covered by app/api/storage/[key]/route.test.ts.
process.env.STORAGE_DRIVER = "s3";

import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { attachments, projects } from "@/db/schema";
import { getS3Bucket, getS3Client } from "@/lib/storage/client";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function getRequest(params: { id: string }) {
  return GET(new Request("http://localhost"), { params: Promise.resolve(params) });
}

describe("GET /api/attachments/[id]/download", () => {
  const createdProjectIds: string[] = [];
  const createdKeys: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(attachments).where(eq(attachments.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
    while (createdKeys.length) {
      const key = createdKeys.pop();
      if (key) await (await getS3Client()).send(new DeleteObjectCommand({ Bucket: getS3Bucket(), Key: key }));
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

  async function createCompleteAttachment(projectId: string, body: string) {
    const storageKey = randomUUID();
    createdKeys.push(storageKey);
    await (await getS3Client()).send(
      new PutObjectCommand({ Bucket: getS3Bucket(), Key: storageKey, Body: body, ContentType: "text/plain" }),
    );
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId,
        kind: "file",
        fileName: "notes.txt",
        contentType: "text/plain",
        sizeBytes: body.length,
        storageKey,
        uploadStatus: "complete",
      })
      .returning();
    return attachment;
  }

  it("returns 404 for a nonexistent attachment", async () => {
    await signInAsOwner();
    const response = await getRequest({ id: randomUUID() });
    expect(response.status).toBe(404);
  });

  it("returns 404 when there is no project access", async () => {
    const project = await createTestProject();
    const attachment = await createCompleteAttachment(project.id, "hello");
    const response = await getRequest({ id: attachment.id });
    expect(response.status).toBe(404);
  });

  it("redirects to a presigned URL that serves the real object content", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const body = `hello from a download test — ${randomUUID()}`;
    const attachment = await createCompleteAttachment(project.id, body);

    const response = await getRequest({ id: attachment.id });
    expect(response.status).toBe(307);
    const location = response.headers.get("location");
    expect(location).toBeTruthy();

    const objectResponse = await fetch(location!);
    expect(objectResponse.ok).toBe(true);
    expect(await objectResponse.text()).toBe(body);
  });

  it("confirms the bucket stays private: a plain GET without the presigned query params fails", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const attachment = await createCompleteAttachment(project.id, "private content");

    const response = await getRequest({ id: attachment.id });
    const location = new URL(response.headers.get("location")!);
    const plainUrl = `${location.origin}${location.pathname}`;

    const plainResponse = await fetch(plainUrl);
    expect(plainResponse.ok).toBe(false);
  });
});
