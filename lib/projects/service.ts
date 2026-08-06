import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  activityEvents,
  attachments,
  comments,
  projectAccessLinks,
  projects,
  workItems,
} from "@/db/schema";
import { generateUniqueProjectCode } from "./code";
import type { CreateProjectInput, UpdateProjectInput } from "./schemas";

export async function listProjects() {
  return db.query.projects.findMany({
    where: isNull(projects.deletedAt),
    orderBy: [desc(projects.createdAt)],
  });
}

export async function getProject(id: string) {
  return db.query.projects.findFirst({
    where: and(eq(projects.id, id), isNull(projects.deletedAt)),
  });
}

export async function createProject(input: CreateProjectInput) {
  const code = await generateUniqueProjectCode(input.name);
  const [project] = await db
    .insert(projects)
    .values({
      name: input.name,
      description: input.description,
      clientName: input.clientName,
      color: input.color,
      code,
    })
    .returning();
  return project;
}

// Soft delete, per CLAUDE.md's no-hard-deletes rule — and it cascades. Marking
// only the project row left its work items live, so they kept showing on the
// owner board; everything under the project is stamped with the *same*
// timestamp, which is what lets restoreProject put back exactly what this
// removed and nothing else.
//
// Share links need no handling: resolveClientEntry() reads the project through
// getProject(), which filters on deletedAt and 404s.
export async function deleteProject(id: string) {
  const deletedAt = new Date();

  return db.transaction(async (tx) => {
    const [project] = await tx
      .update(projects)
      .set({ deletedAt })
      .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
      .returning();

    if (!project) return undefined;

    const itemIds = tx
      .select({ id: workItems.id })
      .from(workItems)
      .where(eq(workItems.projectId, id));

    // Only rows that are still live get stamped. Anything already soft-deleted
    // keeps its original timestamp, so a later restore leaves it deleted.
    await tx
      .update(comments)
      .set({ deletedAt })
      .where(and(inArray(comments.workItemId, itemIds), isNull(comments.deletedAt)));

    await tx
      .update(activityEvents)
      .set({ deletedAt })
      .where(and(inArray(activityEvents.workItemId, itemIds), isNull(activityEvents.deletedAt)));

    // attachments carry projectId directly (P3.2 made workItemId nullable so a
    // pasted screenshot can exist before its work item does), so they are
    // reachable without going through work items at all.
    await tx
      .update(attachments)
      .set({ deletedAt })
      .where(and(eq(attachments.projectId, id), isNull(attachments.deletedAt)));

    await tx
      .update(workItems)
      .set({ deletedAt })
      .where(and(eq(workItems.projectId, id), isNull(workItems.deletedAt)));

    return project;
  });
}

// Powers the undo window in the owner UI. Restores exactly the rows the
// matching deleteProject() call took down — matched on its timestamp — so a
// work item deleted last week stays deleted.
export async function restoreProject(id: string) {
  return db.transaction(async (tx) => {
    const existing = await tx.query.projects.findFirst({ where: eq(projects.id, id) });
    if (!existing) return undefined;
    // Idempotent: restoring a live project is a no-op, not an error.
    if (!existing.deletedAt) return existing;

    const deletedAt = existing.deletedAt;
    const itemIds = tx
      .select({ id: workItems.id })
      .from(workItems)
      .where(eq(workItems.projectId, id));

    await tx
      .update(comments)
      .set({ deletedAt: null })
      .where(and(inArray(comments.workItemId, itemIds), eq(comments.deletedAt, deletedAt)));

    await tx
      .update(activityEvents)
      .set({ deletedAt: null })
      .where(and(inArray(activityEvents.workItemId, itemIds), eq(activityEvents.deletedAt, deletedAt)));

    await tx
      .update(attachments)
      .set({ deletedAt: null })
      .where(and(eq(attachments.projectId, id), eq(attachments.deletedAt, deletedAt)));

    await tx
      .update(workItems)
      .set({ deletedAt: null })
      .where(and(eq(workItems.projectId, id), eq(workItems.deletedAt, deletedAt)));

    const [project] = await tx
      .update(projects)
      .set({ deletedAt: null })
      .where(eq(projects.id, id))
      .returning();

    return project;
  });
}

// Shown in the delete confirmation so the owner sees exactly what stops
// working before they type the name.
export async function getProjectDeletionImpact(id: string) {
  const [counts] = await db
    .select({
      workItems: sql<number>`count(distinct ${workItems.id})::int`,
      accessLinks: sql<number>`count(distinct ${projectAccessLinks.id})::int`,
    })
    .from(projects)
    .leftJoin(workItems, and(eq(workItems.projectId, projects.id), isNull(workItems.deletedAt)))
    .leftJoin(
      projectAccessLinks,
      and(eq(projectAccessLinks.projectId, projects.id), isNull(projectAccessLinks.revokedAt)),
    )
    .where(eq(projects.id, id));

  return { workItems: counts?.workItems ?? 0, accessLinks: counts?.accessLinks ?? 0 };
}

export async function updateProject(id: string, input: UpdateProjectInput) {
  const { archived, ...fields } = input;
  const [project] = await db
    .update(projects)
    .set({
      ...fields,
      ...(archived === true ? { archivedAt: new Date() } : {}),
      ...(archived === false ? { archivedAt: null } : {}),
    })
    .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
    .returning();
  return project;
}
