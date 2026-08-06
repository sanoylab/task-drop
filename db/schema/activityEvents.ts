import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";
import { workItems } from "./workItems";

export const activityEvents = taskDrop.table("activity_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  workItemId: uuid("work_item_id")
    .notNull()
    .references(() => workItems.id),
  // Free-form (e.g. "status_change", "comment_added"), not a pg enum — new
  // event types shouldn't require a migration. See docs/decisions.md.
  type: text("type").notNull(),
  actor: text("actor").notNull(),
  fromValue: text("from_value"),
  toValue: text("to_value"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Not in SPEC.md's literal column list for this table, but CLAUDE.md's
  // blanket "soft delete on every table" rule takes precedence — see
  // docs/decisions.md.
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
