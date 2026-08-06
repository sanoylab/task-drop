import { customType, integer, text, timestamp } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";

// drizzle-orm has no first-class bytea type; this maps it to Node's Buffer in
// both directions.
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

// File bytes live in their own table, deliberately not as a column on
// `attachments`. Drizzle's findMany/findFirst select every column, so a bytea
// on the attachments row would drag megabytes of image data into every
// attachment listing on the board and the client page. Keeping it separate
// means only lib/storage/ ever touches the bytes, and only by primary key.
//
// This is what the "postgres" storage driver writes to; the "s3" driver never
// touches this table. See docs/decisions.md.
export const attachmentBlobs = taskDrop.table("attachment_blobs", {
  // Matches attachments.storageKey — the random per-upload key, never a
  // filename.
  storageKey: text("storage_key").primaryKey(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
