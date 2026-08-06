import { integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop, attachmentKindEnum, transcriptStatusEnum, uploadStatusEnum } from "./_schema";
import { workItems } from "./workItems";
import { comments } from "./comments";

export const attachments = taskDrop.table("attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  workItemId: uuid("work_item_id")
    .notNull()
    .references(() => workItems.id),
  commentId: uuid("comment_id").references(() => comments.id),
  kind: attachmentKindEnum("kind").notNull(),
  fileName: text("file_name").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  // Random, never derived from the original filename.
  storageKey: text("storage_key").notNull(),
  width: integer("width"),
  height: integer("height"),
  durationSeconds: integer("duration_seconds"),
  transcriptText: text("transcript_text"),
  transcriptStatus: transcriptStatusEnum("transcript_status").notNull().default("none"),
  uploadStatus: uploadStatusEnum("upload_status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
