import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { cookieStore } from "@/lib/test-support/cookie-store";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { GET, POST } = await import("./route");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("@/lib/auth/session");

async function signInAsOwner() {
  const token = await issueOwnerSessionToken("owner@example.com");
  cookieStore.set(OWNER_SESSION_COOKIE, token);
}

function getRequest(params: { id: string }) {
  return GET(new Request("http://localhost"), { params: Promise.resolve(params) });
}

function postRequest(params: { id: string }, body: unknown) {
  return POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve(params),
  });
}

describe("/api/projects/[id]/access-links", () => {
  const createdProjectIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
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

  it("GET returns 401 without an owner session", async () => {
    const response = await getRequest({ id: randomUUID() });
    expect(response.status).toBe(401);
  });

  it("POST returns 401 without an owner session", async () => {
    const response = await postRequest({ id: randomUUID() }, { label: "test" });
    expect(response.status).toBe(401);
  });

  it("POST returns 400 for an invalid body", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await postRequest({ id: project.id }, { canViewAllItems: "not-a-boolean" });
    expect(response.status).toBe(400);
  });

  it("creates an access link and returns the raw token once", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    const response = await postRequest({ id: project.id }, { label: "Ministry UAT team" });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.token).toBeTruthy();
    expect(body.accessLink.label).toBe("Ministry UAT team");
    expect(body.accessLink.tokenHash).not.toBe(body.token);
  });

  it("lists access links created for a project", async () => {
    await signInAsOwner();
    const project = await createTestProject();
    await postRequest({ id: project.id }, { label: "one" });
    await postRequest({ id: project.id }, { label: "two" });

    const response = await getRequest({ id: project.id });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.accessLinks).toHaveLength(2);
  });
});
