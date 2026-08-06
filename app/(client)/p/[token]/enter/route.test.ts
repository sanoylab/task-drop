import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { createAccessLink, getAccessLinkById, revokeAccessLink } from "@/lib/accessLinks/service";
import { CLIENT_SESSION_COOKIE, verifyClientSessionToken } from "@/lib/auth/session";
import { GET } from "./route";

function getRequest(token: string) {
  return GET(new Request(`http://localhost/p/${token}/enter`), { params: Promise.resolve({ token }) });
}

describe("GET /p/[token]/enter", () => {
  const createdProjectIds: string[] = [];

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

  it("returns 404 for an unknown token", async () => {
    const response = await getRequest("nonexistent-token");
    expect(response.status).toBe(404);
  });

  it("returns 404 for a revoked token", async () => {
    const project = await createTestProject();
    const { accessLink, token } = await createAccessLink({ projectId: project.id });
    await revokeAccessLink(accessLink.id);

    const response = await getRequest(token);
    expect(response.status).toBe(404);
  });

  it("sets a client session cookie and redirects back to /p/{token} for a valid token", async () => {
    const project = await createTestProject();
    const { accessLink, token } = await createAccessLink({ projectId: project.id });

    const response = await getRequest(token);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`http://localhost/p/${token}`);

    const setCookie = response.headers.get("set-cookie");
    expect(setCookie).toContain(CLIENT_SESSION_COOKIE);
    expect(setCookie).toContain("HttpOnly");

    const cookieValue = setCookie!.match(new RegExp(`${CLIENT_SESSION_COOKIE}=([^;]+)`))![1];
    const session = await verifyClientSessionToken(cookieValue);
    expect(session?.accessLinkId).toBe(accessLink.id);
  });

  it("updates lastUsedAt on a successful visit", async () => {
    const project = await createTestProject();
    const { accessLink, token } = await createAccessLink({ projectId: project.id });
    expect(accessLink.lastUsedAt).toBeNull();

    await getRequest(token);

    const updated = await getAccessLinkById(accessLink.id);
    expect(updated?.lastUsedAt).not.toBeNull();
  });
});
