import { customType, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";
import { workItems } from "./workItems";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

// Maintained search table (SPEC.md's alternative to a single generated
// column) rather than a generated tsvector column on work_items, because the
// indexed text spans three tables (work item title/description, comment
// bodies, attachment transcripts) and Postgres GENERATED ALWAYS AS columns
// can only reference columns in the same row. Kept in sync by triggers
// defined in the migration SQL, not by Drizzle — see
// db/migrations/0000_*.sql and docs/decisions.md.
export const workItemSearch = taskDrop.table("work_item_search", {
  workItemId: uuid("work_item_id")
    .primaryKey()
    .references(() => workItems.id),
  searchVector: tsvector("search_vector"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
