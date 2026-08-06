import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";
import { baseCodeFromName, generateUniqueProjectCode } from "./code";

describe("baseCodeFromName", () => {
  it("takes the first three letters, uppercased", () => {
    expect(baseCodeFromName("Acme Website")).toBe("ACM");
  });

  it("strips non-letters", () => {
    expect(baseCodeFromName("42 Studios!")).toBe("STU");
  });

  it("falls back to PRJ when there are no letters at all", () => {
    expect(baseCodeFromName("1234")).toBe("PRJ");
  });
});

describe("generateUniqueProjectCode", () => {
  const createdIds: string[] = [];

  afterEach(async () => {
    while (createdIds.length) {
      const id = createdIds.pop();
      if (id) await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function insertProjectWithCode(code: string) {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code })
      .returning();
    createdIds.push(project.id);
    return project;
  }

  it("returns the base code when it's free", async () => {
    const code = await generateUniqueProjectCode(`Unique${randomUUID().slice(0, 8)}`);
    expect(code).toHaveLength(3);
  });

  it("appends a numeric suffix on collision", async () => {
    const name = `Collide${randomUUID().slice(0, 4)}`;
    const base = baseCodeFromName(name);
    await insertProjectWithCode(base);

    const code = await generateUniqueProjectCode(name);
    expect(code).toBe(`${base}2`);
  });
});
