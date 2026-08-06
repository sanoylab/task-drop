import { describeActivityEvent, type ActivityEventLike } from "./activityLabels";

// Pure, no db import — shared by the client-facing item detail page and the
// owner's side panel so both get the same "activity timeline interleaved
// with comments" (SPEC.md's P6.1 line) from one implementation.
export type TimelineAttachment = {
  id: string;
  kind: "image" | "audio" | "file";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  transcriptStatus: string;
  transcriptText: string | null;
};

export type TimelineComment = {
  id: string;
  authorName: string;
  authorType: "owner" | "client";
  body: string;
  createdAt: string | Date;
  attachments: TimelineAttachment[];
};

export type TimelineActivityEvent = ActivityEventLike & {
  id: string;
  createdAt: string | Date;
};

export type TimelineEntry =
  | ({ kind: "comment" } & TimelineComment)
  | { kind: "activity"; id: string; createdAt: string | Date; description: string };

export function buildInterleavedTimeline(
  comments: TimelineComment[],
  activityEvents: TimelineActivityEvent[],
): TimelineEntry[] {
  const commentEntries: TimelineEntry[] = comments.map((comment) => ({ kind: "comment", ...comment }));
  const activityEntries: TimelineEntry[] = activityEvents.map((event) => ({
    kind: "activity",
    id: event.id,
    createdAt: event.createdAt,
    description: describeActivityEvent(event),
  }));

  return [...commentEntries, ...activityEntries].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}
