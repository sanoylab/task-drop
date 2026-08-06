import { beforeAll, describe, expect, it } from "vitest";
import { buildSignedStorageUrl, verifySignedStorageUrl } from "./signing";

function parse(url: string) {
  const parsed = new URL(url, "http://test");
  return {
    key: decodeURIComponent(parsed.pathname.replace("/api/storage/", "")),
    exp: parsed.searchParams.get("exp"),
    sig: parsed.searchParams.get("sig"),
  };
}

describe("signed storage URLs", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET ||= "test-secret-for-storage-signing";
  });

  it("round-trips a signature it just produced", () => {
    const { key, exp, sig } = parse(buildSignedStorageUrl("abc-123", "PUT", 300));
    expect(key).toBe("abc-123");
    expect(verifySignedStorageUrl("abc-123", "PUT", exp, sig)).toBe(true);
  });

  // A URL that lets the browser upload one object must not also let it read
  // any object, so the method is part of the signed payload.
  it("does not accept a PUT signature for a GET", () => {
    const { exp, sig } = parse(buildSignedStorageUrl("abc-123", "PUT", 300));
    expect(verifySignedStorageUrl("abc-123", "GET", exp, sig)).toBe(false);
  });

  it("does not accept a signature issued for a different key", () => {
    const { exp, sig } = parse(buildSignedStorageUrl("key-one", "GET", 300));
    expect(verifySignedStorageUrl("key-two", "GET", exp, sig)).toBe(false);
  });

  it("rejects an expired URL", () => {
    const { key, exp, sig } = parse(buildSignedStorageUrl("abc-123", "GET", -1));
    expect(verifySignedStorageUrl(key, "GET", exp, sig)).toBe(false);
  });

  // Moving the expiry forward must invalidate the signature, or the TTL is
  // decorative.
  it("rejects a tampered expiry", () => {
    const { exp, sig } = parse(buildSignedStorageUrl("abc-123", "GET", 300));
    const later = String(Number(exp) + 86_400);
    expect(verifySignedStorageUrl("abc-123", "GET", later, sig)).toBe(false);
  });

  it("rejects a tampered or missing signature without throwing", () => {
    const { exp } = parse(buildSignedStorageUrl("abc-123", "GET", 300));
    expect(verifySignedStorageUrl("abc-123", "GET", exp, "not-a-signature")).toBe(false);
    expect(verifySignedStorageUrl("abc-123", "GET", exp, null)).toBe(false);
    expect(verifySignedStorageUrl("abc-123", "GET", null, "x")).toBe(false);
    expect(verifySignedStorageUrl("abc-123", "GET", "not-a-number", "x")).toBe(false);
  });

  it("encodes keys safely into the path", () => {
    const url = buildSignedStorageUrl("a/b c", "GET", 300);
    expect(url).not.toContain("a/b c");
    expect(parse(url).key).toBe("a/b c");
  });
});
