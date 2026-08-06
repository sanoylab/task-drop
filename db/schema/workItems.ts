import { jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { taskDrop } from "./_schema";
import { projects } from "./projects";
import { projectAccessLinks } from "./projectAccessLinks";
import {
  clientImpactEnum,
  workItemPriorityEnum,
  workItemStatusEnum,
  workItemTypeEnum,
} from "./_schema";

export const workItems = taskDrop.table(
  "work_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    // Human readable, e.g. "ASA-14". Sequential per project, generated
    // inside a transaction against projects.itemSeq.
    shortRef: text("short_ref").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    type: workItemTypeEnum("type").notNull(),
    status: workItemStatusEnum("status").notNull().default("new"),
    // Owner only — never shown to or set by the client.
    priority: workItemPriorityEnum("priority").notNull().default("medium"),
    // The submitter sets this instead of priority.
    clientImpact: clientImpactEnum("client_impact").notNull().default("annoying"),
    submittedByName: text("submitted_by_name"),
    submittedByEmail: text("submitted_by_email"),
    accessLinkId: uuid("access_link_id").references(() => projectAccessLinks.id),
    // browser, os, viewport, page url, app version — captured automatically.
    environment: jsonb("environment"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("work_items_project_id_short_ref_idx").on(table.projectId, table.shortRef)],
);
