import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { projectAccessLinks, projects } from "@/db/schema";
import { db } from "@/lib/db/client";
import { hashAccessToken } from "./token";
import {
  createAccessLink,
  getAccessLinkById,
  isAccessLinkValid,
  listAccessLinks,
  markAccessLinkUsed,
  resolveAccessLinkByToken,
  revokeAccessLink,
} from "./service";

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

  it("getAccessLinkById returns the row, or undefined for a nonexistent id", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });

    expect((await getAccessLinkById(accessLink.id))?.id).toBe(accessLink.id);
    expect(await getAccessLinkById(randomUUID())).toBeUndefined();
  });

  describe("isAccessLinkValid", () => {
    it("is valid with no revokedAt/expiresAt", () => {
      expect(isAccessLinkValid({ revokedAt: null, expiresAt: null })).toBe(true);
    });

    it("is invalid once revoked", () => {
      expect(isAccessLinkValid({ revokedAt: new Date(), expiresAt: null })).toBe(false);
    });

    it("is invalid once past its expiry", () => {
      expect(isAccessLinkValid({ revokedAt: null, expiresAt: new Date(Date.now() - 1000) })).toBe(false);
    });

    it("is valid before its expiry", () => {
      expect(isAccessLinkValid({ revokedAt: null, expiresAt: new Date(Date.now() + 1000 * 60) })).toBe(true);
    });
  });

  describe("resolveAccessLinkByToken", () => {
    it("resolves a valid token to its access link row", async () => {
      const project = await createTestProject();
      const { accessLink, token } = await createAccessLink({ projectId: project.id });

      const resolved = await resolveAccessLinkByToken(token);
      expect(resolved?.id).toBe(accessLink.id);
    });

    it("returns null for an unknown token", async () => {
      expect(await resolveAccessLinkByToken("nonexistent-token")).toBeNull();
    });

    it("returns null for a revoked token", async () => {
      const project = await createTestProject();
      const { accessLink, token } = await createAccessLink({ projectId: project.id });
      await revokeAccessLink(accessLink.id);

      expect(await resolveAccessLinkByToken(token)).toBeNull();
    });

    it("returns null for an expired token", async () => {
      const project = await createTestProject();
      const { accessLink, token } = await createAccessLink({ projectId: project.id });
      await db
        .update(projectAccessLinks)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(projectAccessLinks.id, accessLink.id));

      expect(await resolveAccessLinkByToken(token)).toBeNull();
    });
  });

  it("markAccessLinkUsed sets lastUsedAt", async () => {
    const project = await createTestProject();
    const { accessLink } = await createAccessLink({ projectId: project.id });
    expect(accessLink.lastUsedAt).toBeNull();

    await markAccessLinkUsed(accessLink.id);
    const updated = await getAccessLinkById(accessLink.id);
    expect(updated?.lastUsedAt).not.toBeNull();
  });
});
