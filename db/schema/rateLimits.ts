import { integer, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";

// No id/deletedAt: this is a pure counter table, not user content — rows are
// naturally superseded by window rollover, never "soft deleted". See
// docs/decisions.md for why this table is exempt from the blanket rule.
export const rateLimits = taskDrop.table(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);
