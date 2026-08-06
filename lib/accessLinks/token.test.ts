import { describe, expect, it } from "vitest";
import { generateAccessToken, hashAccessToken } from "./token";

describe("generateAccessToken", () => {
  it("generates a URL-safe token with no padding characters", () => {
    const token = generateAccessToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("generates a different token every call", () => {
    const a = generateAccessToken();
    const b = generateAccessToken();
    expect(a).not.toBe(b);
  });
});

describe("hashAccessToken", () => {
  it("is deterministic for the same input", () => {
    const token = generateAccessToken();
    expect(hashAccessToken(token)).toBe(hashAccessToken(token));
  });

  it("produces a 64-char hex sha256 digest", () => {
    const hash = hashAccessToken("some-token");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces different hashes for different tokens", () => {
    expect(hashAccessToken(generateAccessToken())).not.toBe(hashAccessToken(generateAccessToken()));
  });
});
