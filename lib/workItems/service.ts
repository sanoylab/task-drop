import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachments, workItems } from "@/db/schema";
import { generateShortRef } from "./shortRef";
import type { CreateWorkItemInput, UpdateWorkItemInput } from "./schemas";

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
