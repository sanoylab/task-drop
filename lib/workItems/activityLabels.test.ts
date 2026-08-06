import { describe, expect, it } from "vitest";
import { describeActivityEvent } from "./activityLabels";

describe("describeActivityEvent", () => {
  it("describes a status change", () => {
    expect(
      describeActivityEvent({
        type: "status_change",
        actor: "You",
        fromValue: "new",
        toValue: "in_progress",
      }),
    ).toBe("You changed status from new to in_progress");
  });

  it("describes item creation", () => {
    expect(
      describeActivityEvent({ type: "created", actor: "Jordan", fromValue: null, toValue: null }),
    ).toBe("Jordan created this item");
  });

  it("falls back to a generic description for unknown event types", () => {
    expect(
      describeActivityEvent({ type: "comment_added", actor: "You", fromValue: null, toValue: null }),
    ).toBe("You — comment_added");
  });
});
