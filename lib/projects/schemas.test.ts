import { describe, expect, it } from "vitest";
import { createProjectInputSchema, updateProjectInputSchema } from "./schemas";

describe("createProjectInputSchema", () => {
  it("accepts a name-only payload", () => {
    expect(createProjectInputSchema.safeParse({ name: "Acme Website" }).success).toBe(true);
  });

  it("rejects an empty name", () => {
    expect(createProjectInputSchema.safeParse({ name: "" }).success).toBe(false);
  });

  it("rejects a missing name", () => {
    expect(createProjectInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("updateProjectInputSchema", () => {
  it("accepts an empty object (no-op update)", () => {
    expect(updateProjectInputSchema.safeParse({}).success).toBe(true);
  });

  it("accepts an archive toggle", () => {
    expect(updateProjectInputSchema.safeParse({ archived: true }).success).toBe(true);
  });

  it("accepts nulling out an optional field", () => {
    expect(updateProjectInputSchema.safeParse({ description: null }).success).toBe(true);
  });
});
