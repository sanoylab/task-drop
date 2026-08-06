import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { hashAccessToken } from "./token";
import { createAccessLink, listAccessLinks, revokeAccessLink } from "./service";

describe("access link service", () => {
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
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  it("creates an access link and returns the raw token alongside the hashed row", async () => {
    const project = await createTestProject();
    const { accessLink, token } = await createAccessLink({ projectId: project.id, label: "UAT team" });

    expect(token).toBeTruthy();
    expect(accessLink.tokenHash).toBe(hashAccessToken(token));
    expect(accessLink.tokenHash).not.toBe(token);
    expect(accessLink.label).toBe("UAT team");
    expect(accessLink.canViewAllItems).toBe(true);
    expect(accessLink.revokedAt).toBeNull();
  });

  it("defaults canViewAllItems to true and accepts an explicit false", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id, canViewAllItems: false });
    expect(accessLink.canViewAllItems).toBe(false);
  });

  it("lists access links for a project, most recent first", async () => {
    const project = await createTestProject();
    const first = await createAccessLink({ projectId: project.id, label: "first" });
    const second = await createAccessLink({ projectId: project.id, label: "second" });

    const links = await listAccessLinks(project.id);
    expect(links.map((l) => l.id)).toEqual([second.accessLink.id, first.accessLink.id]);
  });

  it("revokes an access link by setting revokedAt", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });

    const revoked = await revokeAccessLink(accessLink.id);
    expect(revoked?.revokedAt).not.toBeNull();
  });

  it("returns undefined when revoking a nonexistent access link", async () => {
    const revoked = await revokeAccessLink(randomUUID());
    expect(revoked).toBeUndefined();
  });
});
