import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { activityEvents, projectAccessLinks, projects, workItemSearch, workItems } from "@/db/schema";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET: GET_ITEM } = await import("./route");
const { GET: GET_ACTIVITY } = await import("./activity/route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE, issueClientSessionToken, CLIENT_SESSION_COOKIE } =
  await import("@/lib/auth/session");
const { createProject } = await import("@/lib/projects/service");
const { createWorkItem } = await import("@/lib/workItems/service");
const { createAccessLink } = await import("@/lib/accessLinks/service");

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}
const req = () => new Request("http://test");

// The client's request detail panel reads these two endpoints, so they had to
// stop being owner-only. That widening is only safe if the per-item check
// holds: a submit-only link must not be able to read an item that belongs to a
// different link. These tests exist for that, not for the happy path.
describe("work item detail access for anonymous clients", () => {
  const projectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    cookieStore.clear();
    while (projectIds.length) {
      const id = projectIds.pop()!;
      const items = await db.query.workItems.findMany({ where: eq(workItems.projectId, id) });
      for (const item of items) {
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
        await db.delete(activityEvents).where(eq(activityEvents.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
      await db.delete(projectAccessLinks).where(eq(projectAccessLinks.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function scenario() {
    cookieStore.set(OWNER_SESSION_COOKIE, await issueOwnerSessionToken("owner@example.com"));
    const project = await createProject({ name: `Access ${randomUUID().slice(0, 8)}` });
    projectIds.push(project.id);

    // Both submit-only — canViewAllItems defaults to TRUE in the schema, so
    // without this the per-item check is never the thing being exercised.
    const { accessLink: mine } = await createAccessLink({
      projectId: project.id,
      label: "mine",
      canViewAllItems: false,
    });
    const { accessLink: theirs } = await createAccessLink({
      projectId: project.id,
      label: "theirs",
      canViewAllItems: false,
    });
    const { accessLink: viewAll } = await createAccessLink({
      projectId: project.id,
      label: "view all",
      canViewAllItems: true,
    });

    const item = await createWorkItem({
      projectId: project.id,
      title: "Submitted through my link",
      type: "bug",
      clientImpact: "annoying",
      accessLinkId: mine.id,
    });

    return { project, mine, theirs, viewAll, item };
  }

  async function signInAsClient(accessLinkId: string) {
    cookieStore.clear();
    cookieStore.set(CLIENT_SESSION_COOKIE, await issueClientSessionToken(accessLinkId));
  }

  it("lets the client who submitted it read the item and its activity", async () => {
    const { mine, item } = await scenario();
    await signInAsClient(mine.id);

    expect((await GET_ITEM(req(), params(item.id))).status).toBe(200);
    expect((await GET_ACTIVITY(req(), params(item.id))).status).toBe(200);
  });

  // The whole reason these tests exist.
  it("404s for a submit-only link belonging to someone else", async () => {
    const { theirs, item } = await scenario();
    await signInAsClient(theirs.id);

    expect((await GET_ITEM(req(), params(item.id))).status).toBe(404);
    expect((await GET_ACTIVITY(req(), params(item.id))).status).toBe(404);
  });

  it("allows a canViewAllItems link to read any item in its project", async () => {
    const { viewAll, item } = await scenario();
    await signInAsClient(viewAll.id);

    expect((await GET_ITEM(req(), params(item.id))).status).toBe(200);
    expect((await GET_ACTIVITY(req(), params(item.id))).status).toBe(200);
  });

  it("still lets the owner read anything", async () => {
    const { item } = await scenario();
    expect((await GET_ITEM(req(), params(item.id))).status).toBe(200);
    expect((await GET_ACTIVITY(req(), params(item.id))).status).toBe(200);
  });

  it("404s with no session at all", async () => {
    const { item } = await scenario();
    cookieStore.clear();

    expect((await GET_ITEM(req(), params(item.id))).status).toBe(404);
    expect((await GET_ACTIVITY(req(), params(item.id))).status).toBe(404);
  });

  it("404s for an unknown id rather than leaking that it does not exist", async () => {
    await scenario();
    const response = await GET_ITEM(req(), params(randomUUID()));
    expect(response.status).toBe(404);
  });
});
