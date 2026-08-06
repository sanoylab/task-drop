import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { workItems } from "@/db/schema";
import { generateShortRef } from "./shortRef";
import type { CreateWorkItemInput, UpdateWorkItemInput } from "./schemas";

export async function listWorkItemsByProject(projectId: string) {
  return db.query.workItems.findMany({
    where: and(eq(workItems.projectId, projectId), isNull(workItems.deletedAt)),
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
