import { describe, expect, it } from "vitest";
import { getStoredIdentity, storeIdentity, type IdentityStorage } from "./identity";

function fakeStorage(initial: Record<string, string> = {}): IdentityStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("getStoredIdentity", () => {
  it("returns null when nothing is stored", () => {
    expect(getStoredIdentity(fakeStorage())).toBeNull();
  });

  it("returns null when storage is undefined (SSR)", () => {
    expect(getStoredIdentity(undefined)).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    expect(getStoredIdentity(fakeStorage({ "taskdrop:identity": "not json" }))).toBeNull();
  });

  it("returns null when name or email is missing or blank", () => {
    expect(getStoredIdentity(fakeStorage({ "taskdrop:identity": JSON.stringify({ name: "Jordan" }) }))).toBeNull();
    expect(
      getStoredIdentity(fakeStorage({ "taskdrop:identity": JSON.stringify({ name: "  ", email: "a@b.com" }) })),
    ).toBeNull();
  });

  it("returns the stored identity when valid", () => {
    const storage = fakeStorage({
      "taskdrop:identity": JSON.stringify({ name: "Jordan Lee", email: "jordan@example.com" }),
    });
    expect(getStoredIdentity(storage)).toEqual({ name: "Jordan Lee", email: "jordan@example.com" });
  });
});

describe("storeIdentity", () => {
  it("round-trips through getStoredIdentity", () => {
    const storage = fakeStorage();
    storeIdentity({ name: "Jordan Lee", email: "jordan@example.com" }, storage);
    expect(getStoredIdentity(storage)).toEqual({ name: "Jordan Lee", email: "jordan@example.com" });
  });

  it("is a no-op when storage is undefined (SSR)", () => {
    expect(() => storeIdentity({ name: "Jordan", email: "jordan@example.com" }, undefined)).not.toThrow();
  });
});
