import { beforeEach, describe, expect, it, vi } from "vitest";

// getOwnerSession() (called by requireProjectAccess) reads next/headers'
// cookies(), which only works inside a live Next.js request context.
// Mocking it lets this run as a plain unit test instead of requiring a
// running server.
const cookieStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { value: cookieStore.get(name) } : undefined),
  }),
}));

const { requireProjectAccess } = await import("./access");
const { issueOwnerSessionToken, OWNER_SESSION_COOKIE } = await import("./session");

describe("requireProjectAccess", () => {
  beforeEach(() => {
    cookieStore.clear();
  });

  it("grants owner access when a valid owner session cookie is present", async () => {
    const token = await issueOwnerSessionToken("owner@example.com");
    cookieStore.set(OWNER_SESSION_COOKIE, token);

    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toEqual({ role: "owner" });
  });

  it("denies access with no session cookie (client path stubbed until Phase 4)", async () => {
    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toBeNull();
  });

  it("denies access with a garbage session cookie", async () => {
    cookieStore.set(OWNER_SESSION_COOKIE, "not-a-real-token");
    const grant = await requireProjectAccess("11111111-1111-1111-1111-111111111111");
    expect(grant).toBeNull();
  });
});
