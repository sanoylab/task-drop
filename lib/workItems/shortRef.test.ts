import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";
import { generateShortRef } from "./shortRef";

describe("generateShortRef", () => {
  const createdIds: string[] = [];

  afterEach(async () => {
    while (createdIds.length) {
      const id = createdIds.pop();
      if (id) await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdIds.push(project.id);
    return project;
  }

  it("produces CODE-1 for the first item, incrementing from there", async () => {
    const project = await createTestProject();
    const first = await db.transaction((tx) => generateShortRef(tx, project.id));
    const second = await db.transaction((tx) => generateShortRef(tx, project.id));
    expect(first).toBe(`${project.code}-1`);
    expect(second).toBe(`${project.code}-2`);
  });

  it("produces unique refs under concurrent calls", async () => {
    const project = await createTestProject();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => db.transaction((tx) => generateShortRef(tx, project.id))),
    );
    expect(new Set(results).size).toBe(20);
  });

  it("throws for a nonexistent project", async () => {
    await expect(
      db.transaction((tx) => generateShortRef(tx, "00000000-0000-0000-0000-000000000000")),
    ).rejects.toThrow();
  });
});
