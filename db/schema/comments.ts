import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop, commentAuthorTypeEnum } from "./_schema";
import { workItems } from "./workItems";

export const comments = taskDrop.table("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  workItemId: uuid("work_item_id")
    .notNull()
    .references(() => workItems.id),
  authorName: text("author_name").notNull(),
  authorType: commentAuthorTypeEnum("author_type").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
