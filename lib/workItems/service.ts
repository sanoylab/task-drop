import { and, desc, eq, exists, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachments, projects, workItems, workItemSearch } from "@/db/schema";
import { generateShortRef } from "./shortRef";
import type { BoardFilter, CreateWorkItemInput, UpdateWorkItemInput } from "./schemas";

export async function listWorkItemsByProject(projectId: string) {
  return db.query.workItems.findMany({
    where: and(eq(workItems.projectId, projectId), isNull(workItems.deletedAt)),
    orderBy: [desc(workItems.createdAt)],
  });
}

// SPEC.md: "canViewAllItems decides whether the client sees every item in
// the project or only items submitted through their link." Used by the
// client landing page (P4.4) when the access link's canViewAllItems is
// false; a canViewAllItems=true link just calls listWorkItemsByProject.
export async function listWorkItemsByProjectAndAccessLink(projectId: string, accessLinkId: string) {
  return db.query.workItems.findMany({
    where: and(
      eq(workItems.projectId, projectId),
      eq(workItems.accessLinkId, accessLinkId),
      isNull(workItems.deletedAt),
    ),
    orderBy: [desc(workItems.createdAt)],
  });
}

// SPEC.md's owner board: spans every project at once, "project" is just one
// of the filter dimensions — unlike listWorkItemsByProject, which is
// inherently single-project (the client-facing pages, which never need a
// cross-project view).
export async function listWorkItemsForBoard(filters: BoardFilter) {
  const conditions: SQL[] = [
    isNull(workItems.deletedAt),
    // Belt and braces alongside deleteProject()'s cascade. The cascade stamps
    // work items at delete time, but it cannot reach projects deleted before
    // it existed — and any future path that soft-deletes a project without
    // cascading would silently resurrect its items on the board.
    exists(
      db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, workItems.projectId), isNull(projects.deletedAt))),
    ),
  ];

  if (filters.projectId) conditions.push(eq(workItems.projectId, filters.projectId));
  if (filters.type) conditions.push(eq(workItems.type, filters.type));
  if (filters.status) conditions.push(eq(workItems.status, filters.status));
  if (filters.clientImpact) conditions.push(eq(workItems.clientImpact, filters.clientImpact));

  if (filters.submitter) {
    const pattern = `%${filters.submitter}%`;
    conditions.push(or(ilike(workItems.submittedByName, pattern), ilike(workItems.submittedByEmail, pattern))!);
  }

  if (filters.hasAttachments) {
    conditions.push(
      exists(
        db
          .select({ id: attachments.id })
          .from(attachments)
          .where(and(eq(attachments.workItemId, workItems.id), isNull(attachments.deletedAt))),
      ),
    );
  }

  if (filters.search) {
    // P1.6's maintained work_item_search table covers title, description,
    // comment bodies, and attachment transcripts (see its trigger SQL) —
    // wired here rather than the plain title/description ILIKE P5.1 used as
    // a placeholder. websearch_to_tsquery (Postgres 11+) accepts plain
    // human search syntax (quotes, OR, -exclusion) instead of requiring
    // tsquery's own operator syntax.
    conditions.push(
      exists(
        db
          .select({ workItemId: workItemSearch.workItemId })
          .from(workItemSearch)
          .where(
            and(
              eq(workItemSearch.workItemId, workItems.id),
              sql`${workItemSearch.searchVector} @@ websearch_to_tsquery('english', ${filters.search})`,
            ),
          ),
      ),
    );
  }

  // Plain query builder, not db.query.workItems.findMany: the relational
  // query API aliases its FROM table internally, which breaks correlation
  // for the hasAttachments EXISTS subquery above (Postgres error: "invalid
  // reference to FROM-clause entry for table work_items" — confirmed by
  // testing, not a guess). select().from() keeps the same `workItems` table
  // reference in both the outer query and the subquery, so it correlates.
  return db
    .select()
    .from(workItems)
    .where(and(...conditions))
    .orderBy(desc(workItems.createdAt));
}

export async function getWorkItem(id: string) {
  return db.query.workItems.findFirst({
    where: and(eq(workItems.id, id), isNull(workItems.deletedAt)),
  });
}

export async function createWorkItem(input: CreateWorkItemInput) {
  return db.transaction(async (tx) => {
    const shortRef = await generateShortRef(tx, input.projectId);
    const [workItem] = await tx
      .insert(workItems)
      .values({
        projectId: input.projectId,
        shortRef,
        title: input.title,
        description: input.description,
        type: input.type,
        clientImpact: input.clientImpact,
        priority: input.priority,
        submittedByName: input.submittedByName,
        submittedByEmail: input.submittedByEmail,
        accessLinkId: input.accessLinkId,
        environment: input.environment,
      })
      .returning();

    if (input.attachmentIds?.length) {
      // Scoped to this project and still-unlinked so a client can't hijack
      // another item's (or another project's) attachment by guessing an id.
      const linked = await tx
        .update(attachments)
        .set({ workItemId: workItem.id })
        .where(
          and(
            inArray(attachments.id, input.attachmentIds),
            eq(attachments.projectId, input.projectId),
            isNull(attachments.workItemId),
          ),
        )
        .returning({ id: attachments.id });

      // P3.7's decisions log gap: a transcript that finished *before* this
      // item existed already has its final text but never triggered a
      // search refresh, since work_item_id (not touched by that trigger)
      // was still null at the time. Refresh once now that it's linked.
      if (linked.length > 0) {
        await tx.execute(sql`select task_drop.refresh_work_item_search(${workItem.id})`);
      }
    }

    return workItem;
  });
}

export async function updateWorkItem(id: string, input: UpdateWorkItemInput) {
  const [workItem] = await db
    .update(workItems)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(workItems.id, id), isNull(workItems.deletedAt)))
    .returning();
  return workItem;
}
