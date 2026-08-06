import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachments, comments, notificationEvents, projectAccessLinks, projects, workItems, workItemSearch } from "@/db/schema";
import { db } from "@/lib/db/client";
import { createAccessLink } from "@/lib/accessLinks/service";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { createWorkItem } from "@/lib/workItems/service";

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

function getRequest(params: { id: string }) {
  return GET(new Request("http://localhost"), { params: Promise.resolve(params) });
}

function postRequest(params: { id: string }, body: unknown) {
  return POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve(params),
  });
}

describe("/api/work-items/[id]/comments", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      await db.delete(attachments).where(eq(attachments.projectId, id));
      for (const item of items) {
        await db.delete(comments).where(eq(comments.workItemId, item.id));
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

  it("GET returns 404 for a nonexistent work item", async () => {
    await signInAsOwner();
    const response = await getRequest({ id: randomUUID() });
    expect(response.status).toBe(404);
  });

  it("GET returns 404 with no access", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const response = await getRequest({ id: item.id });
    expect(response.status).toBe(404);
  });

  it("POST as owner creates a comment authored as 'Owner', ignoring any submitted authorName", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });

    const response = await postRequest({ id: item.id }, { body: "Looking into this", authorName: "Impersonator" });
    expect(response.status).toBe(201);
    const created = await response.json();
    expect(created.comment.authorName).toBe("Owner");
    expect(created.comment.authorType).toBe("owner");
  });

  it("POST as a client requires an authorName and records authorType=client", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const { accessLink } = await createAccessLink({ projectId: project.id });
    await signInAsClient(accessLink.id);

    const missingName = await postRequest({ id: item.id }, { body: "No name given" });
    expect(missingName.status).toBe(400);

    const response = await postRequest({ id: item.id }, { body: "Here's an update", authorName: "Jordan Lee" });
    expect(response.status).toBe(201);
    const created = await response.json();
    expect(created.comment.authorName).toBe("Jordan Lee");
    expect(created.comment.authorType).toBe("client");
  });

  it("POST/GET returns 404 for a scoped client trying to comment on someone else's item", async () => {
    const project = await createTestProject();
    const { accessLink: ownLink } = await createAccessLink({ projectId: project.id, canViewAllItems: false });
    const { accessLink: otherLink } = await createAccessLink({ projectId: project.id, canViewAllItems: false });
    const item = await createWorkItem({
      projectId: project.id,
      title: "Someone else's item",
      type: "bug",
      accessLinkId: otherLink.id,
    });

    await signInAsClient(ownLink.id);
    const getResponse = await getRequest({ id: item.id });
    expect(getResponse.status).toBe(404);

    const postResponse = await postRequest({ id: item.id }, { body: "Trying to comment", authorName: "Jordan" });
    expect(postResponse.status).toBe(404);
  });

  it("GET lists comments in order", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    await postRequest({ id: item.id }, { body: "First" });
    await postRequest({ id: item.id }, { body: "Second" });

    const response = await getRequest({ id: item.id });
    const body = await response.json();
    expect(body.comments.map((c: { body: string }) => c.body)).toEqual(["First", "Second"]);
  });

  it("POST queues a new_comment notification for a client comment, but not for an owner comment", async () => {
    const project = await createTestProject();
    const item = await createWorkItem({ projectId: project.id, title: "Item", type: "bug" });
    const { accessLink } = await createAccessLink({ projectId: project.id });

    await signInAsOwner();
    await postRequest({ id: item.id }, { body: "Owner reply" });
    let queued = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    expect(queued).toHaveLength(0);

    cookieStore.clear();
    await signInAsClient(accessLink.id);
    await postRequest({ id: item.id }, { body: "Client follow-up", authorName: "Jordan" });
    queued = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    expect(queued).toHaveLength(1);
    expect(queued[0].type).toBe("new_comment");
  });
});
