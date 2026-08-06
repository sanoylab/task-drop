import { describe, expect, it } from "vitest";
import { canAccessWorkItem } from "./access";

describe("canAccessWorkItem", () => {
  it("always grants the owner access", () => {
    expect(canAccessWorkItem({ role: "owner" }, { accessLinkId: "some-other-link" })).toBe(true);
    expect(canAccessWorkItem({ role: "owner" }, { accessLinkId: null })).toBe(true);
  });

  it("grants a canViewAllItems client access to any item in the project", () => {
    const access = { role: "client" as const, accessLinkId: "link-a", canViewAllItems: true };
    expect(canAccessWorkItem(access, { accessLinkId: "link-b" })).toBe(true);
    expect(canAccessWorkItem(access, { accessLinkId: null })).toBe(true);
  });

  it("grants a scoped client access only to items submitted through their own link", () => {
    const access = { role: "client" as const, accessLinkId: "link-a", canViewAllItems: false };
    expect(canAccessWorkItem(access, { accessLinkId: "link-a" })).toBe(true);
    expect(canAccessWorkItem(access, { accessLinkId: "link-b" })).toBe(false);
    expect(canAccessWorkItem(access, { accessLinkId: null })).toBe(false);
  });
});
