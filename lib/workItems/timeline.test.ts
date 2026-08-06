import { describe, expect, it } from "vitest";
import { buildInterleavedTimeline } from "./timeline";

describe("buildInterleavedTimeline", () => {
  it("interleaves comments and activity events in chronological order", () => {
    const timeline = buildInterleavedTimeline(
      [
        {
          id: "c1",
          authorName: "Jordan",
          authorType: "client",
          body: "Any update?",
          createdAt: "2026-01-01T12:00:00.000Z",
          attachments: [],
        },
      ],
      [
        {
          id: "a1",
          type: "created",
          actor: "Jordan",
          fromValue: null,
          toValue: null,
          createdAt: "2026-01-01T10:00:00.000Z",
        },
        {
          id: "a2",
          type: "status_change",
          actor: "Owner",
          fromValue: "new",
          toValue: "in_progress",
          createdAt: "2026-01-01T14:00:00.000Z",
        },
      ],
    );

    expect(timeline.map((entry) => entry.id)).toEqual(["a1", "c1", "a2"]);
    expect(timeline.map((entry) => entry.kind)).toEqual(["activity", "comment", "activity"]);
  });

  it("returns an empty array when there is nothing to show", () => {
    expect(buildInterleavedTimeline([], [])).toEqual([]);
  });

  it("describes activity entries using describeActivityEvent's formatting", () => {
    const timeline = buildInterleavedTimeline(
      [],
      [{ id: "a1", type: "created", actor: "Jordan", fromValue: null, toValue: null, createdAt: new Date() }],
    );
    expect(timeline[0]).toMatchObject({ kind: "activity", description: "Jordan created this item" });
  });
});
