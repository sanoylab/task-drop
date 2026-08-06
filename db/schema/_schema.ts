import { pgSchema } from "drizzle-orm/pg-core";

// Every table lives on this schema, never on `public`. See CLAUDE.md's
// "Database — owner directive, non-negotiable" section.
export const taskDrop = pgSchema("task_drop");

export const workItemTypeEnum = taskDrop.enum("work_item_type", [
  "bug",
  "feature",
  "question",
  "change",
]);

export const workItemStatusEnum = taskDrop.enum("work_item_status", [
  "new",
  "in_progress",
  "needs_info",
  "ready_to_test",
  "done",
  "declined",
]);

export const workItemPriorityEnum = taskDrop.enum("work_item_priority", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const clientImpactEnum = taskDrop.enum("client_impact", [
  "blocking",
  "annoying",
  "nice_to_have",
]);

export const attachmentKindEnum = taskDrop.enum("attachment_kind", [
  "image",
  "file",
  "audio",
]);

export const transcriptStatusEnum = taskDrop.enum("transcript_status", [
  "none",
  "pending",
  "done",
  "failed",
]);

export const uploadStatusEnum = taskDrop.enum("upload_status", [
  "pending",
  "complete",
]);

export const commentAuthorTypeEnum = taskDrop.enum("comment_author_type", [
  "owner",
  "client",
]);

export const notificationTypeEnum = taskDrop.enum("notification_type", [
  "new_item",
  "new_comment",
]);
