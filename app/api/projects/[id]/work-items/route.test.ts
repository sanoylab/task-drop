import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { attachments, notificationEvents, projectAccessLinks, projects, workItems, workItemSearch } from "@/db/schema";
import { createAccessLink } from "@/lib/accessLinks/service";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET, POST } = await import("./route");
const { issueOwnerSessionToken, issueClientSessionToken, OWNER_SESSION_COOKIE, CLIENT_SESSION_COOKIE } = await import(
  "@/lib/auth/session"
);

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

async function signInAsClient(accessLinkId: string) {
  const token = await issueClientSessionToken(accessLinkId);
  cookieStore.set(CLIENT_SESSION_COOKIE, token);
}

describe("/api/projects/[id]/work-items", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
      await db.delete(notificationEvents).where(eq(notificationEvents.projectId, id));
      await db.delete(projectAccessLinks).where(eq(projectAccessLinks.projectId, id));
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
    return new Request("http://localhost/api/projects/x/work-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("GET returns 401 when not signed in", async () => {
    const project = await createTestProject();
    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(401);
  });

  it("POST creates a work item and GET lists it", async () => {
    await signInAsOwner();
    const project = await createTestProject();

    const createResponse = await POST(postRequest({ title: "Handler test item", type: "bug" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.workItem.shortRef).toBe(`${project.code}-1`);

    const listResponse = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id }),
    });
    const listed = await listResponse.json();
    expect(listed.workItems.map((item: { id: string }) => item.id)).toContain(created.workItem.id);
  });

  it("POST returns 400 for an invalid payload", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await POST(postRequest({ title: "" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(400);
  });

  it("POST returns 404 for an anonymous caller with no access", async () => {
    const project = await createTestProject();
    const response = await POST(postRequest({ title: "test", type: "bug" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(404);
  });

  it("POST lets a client with a valid access link submit, forcing accessLinkId and ignoring priority", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    await signInAsClient(accessLink.id);

    const response = await POST(
      postRequest({
        title: "Client-submitted bug",
        type: "bug",
        clientImpact: "blocking",
        priority: "critical",
        accessLinkId: randomUUID(),
        submittedByName: "Jordan Lee",
        submittedByEmail: "jordan@example.com",
      }),
      { params: Promise.resolve({ id: project.id }) },
    );
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.workItem.accessLinkId).toBe(accessLink.id);
    expect(body.workItem.priority).toBe("medium");
    expect(body.workItem.submittedByName).toBe("Jordan Lee");
  });

  it("POST links pre-uploaded attachmentIds to the new work item", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: project.id,
        kind: "image",
        fileName: "screenshot.png",
        contentType: "image/png",
        sizeBytes: 100,
        storageKey: randomUUID(),
        uploadStatus: "complete",
      })
      .returning();

    const response = await POST(postRequest({ title: "With attachment", type: "bug", attachmentIds: [attachment.id] }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(201);
    const body = await response.json();

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.workItemId).toBe(body.workItem.id);

    await db.delete(attachments).where(eq(attachments.id, attachment.id));
  });

  it("POST queues a new_item notification for a client submission, but not for an owner submission", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    await signInAsClient(accessLink.id);

    await POST(postRequest({ title: "Client bug", type: "bug" }), { params: Promise.resolve({ id: project.id }) });

    const clientQueued = await db.query.notificationEvents.findMany({
      where: eq(notificationEvents.projectId, project.id),
    });
    expect(clientQueued).toHaveLength(1);
    expect(clientQueued[0].type).toBe("new_item");

    cookieStore.clear();
    await signInAsOwner();
    await POST(postRequest({ title: "Owner-created bug", type: "bug" }), { params: Promise.resolve({ id: project.id }) });

    const afterOwnerSubmit = await db.query.notificationEvents.findMany({
      where: eq(notificationEvents.projectId, project.id),
    });
    expect(afterOwnerSubmit).toHaveLength(1); // still just the client one
  });
});
