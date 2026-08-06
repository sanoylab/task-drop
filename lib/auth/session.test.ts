import { describe, expect, it } from "vitest";
import { issueOwnerSessionToken, verifyOwnerSessionToken } from "./session";

describe("owner session tokens", () => {
  it("round-trips a valid token", async () => {
    const token = await issueOwnerSessionToken("owner@example.com");
    const session = await verifyOwnerSessionToken(token);
    expect(session).toEqual({ email: "owner@example.com" });
  });

  it("rejects a garbage token", async () => {
    const session = await verifyOwnerSessionToken("not-a-real-token");
    expect(session).toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await issueOwnerSessionToken("owner@example.com");
    const original = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "a-completely-different-secret-value";
    try {
      const session = await verifyOwnerSessionToken(token);
      expect(session).toBeNull();
    } finally {
      process.env.SESSION_SECRET = original;
    }
  });
});
