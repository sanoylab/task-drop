import { boolean, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";
import { projects } from "./projects";

export const projectAccessLinks = taskDrop.table("project_access_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  // Only the hash is stored — the raw token is shown to the owner once and
  // never persisted. See SPEC.md's Access model.
  tokenHash: text("token_hash").notNull().unique(),
  label: text("label"),
  canViewAllItems: boolean("can_view_all_items").notNull().default(true),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
