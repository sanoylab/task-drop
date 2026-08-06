import { integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";

export const projects = taskDrop.table("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  clientName: text("client_name"),
  color: text("color"),
  // Short uppercase prefix for shortRef ("ASA" -> "ASA-14"), derived from
  // `name` at creation and unique across projects. Not in SPEC.md's literal
  // projects column list — see docs/decisions.md.
  code: text("code").notNull().unique(),
  // Atomically incremented inside the transaction that creates a work item
  // to produce the numeric part of shortRef. Same rationale as `code`.
  itemSeq: integer("item_seq").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});
