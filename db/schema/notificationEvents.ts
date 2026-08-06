import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { notificationTypeEnum, taskDrop } from "./_schema";
import { projects } from "./projects";

// A queue, not user content — no deletedAt (same exemption reasoning as
// rateLimits: see docs/decisions.md). Rows are naturally superseded once
// sentAt is set; nothing ever needs to "undelete" a sent notification.
export const notificationEvents = taskDrop.table("notification_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  type: notificationTypeEnum("type").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});
