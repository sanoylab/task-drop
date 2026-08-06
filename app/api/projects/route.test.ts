import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieStore } from "@/lib/test-support/cookie-store";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";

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

describe("GET /api/projects", () => {
  beforeEach(() => cookieStore.clear());

  it("returns 401 when not signed in", async () => {
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("lists projects when signed in as owner", async () => {
    await signInAsOwner();
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Array.isArray(body.projects)).toBe(true);
  });
});

describe("POST /api/projects", () => {
  const createdIds: string[] = [];

  beforeEach(() => cookieStore.clear());

  afterEach(async () => {
    while (createdIds.length) {
      const id = createdIds.pop();
      if (id) await db.delete(projects).where(eq(projects.id, id));
    }
  });

  function jsonRequest(body: unknown) {
    return new Request("http://localhost/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("returns 401 when not signed in", async () => {
    const response = await POST(jsonRequest({ name: "Should not be created" }));
    expect(response.status).toBe(401);
  });

  it("returns 400 for an invalid payload", async () => {
    await signInAsOwner();
    const response = await POST(jsonRequest({ name: "" }));
    expect(response.status).toBe(400);
  });

  it("creates a project when signed in with a valid payload", async () => {
    await signInAsOwner();
    const name = `Handler Test ${randomUUID()}`;
    const response = await POST(jsonRequest({ name }));
    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.project.name).toBe(name);
    expect(body.project.code).toHaveLength(3);
    createdIds.push(body.project.id);
  });
});
