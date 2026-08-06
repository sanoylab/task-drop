import { describe, expect, it } from "vitest";
import { buildBoardQueryString } from "./useWorkItemsBoard";

describe("buildBoardQueryString", () => {
  it("returns an empty string for no filters", () => {
    expect(buildBoardQueryString({})).toBe("");
  });

  it("omits undefined and empty-string values", () => {
    expect(buildBoardQueryString({ projectId: undefined, search: "" })).toBe("");
  });

  it("includes every provided filter", () => {
    const query = buildBoardQueryString({ type: "bug", status: "new", hasAttachments: true });
    const params = new URLSearchParams(query.slice(1));
    expect(params.get("type")).toBe("bug");
    expect(params.get("status")).toBe("new");
    expect(params.get("hasAttachments")).toBe("true");
  });
});
