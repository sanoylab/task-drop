import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { activityEvents, workItems, workItemStatusEnum } from "@/db/schema";
import { maybeSendStatusChangeEmail } from "@/lib/email/statusChangeEmail";

export type WorkItemStatus = (typeof workItemStatusEnum.enumValues)[number];

const ALL_STATUSES = workItemStatusEnum.enumValues;
const CLOSED_STATUSES: WorkItemStatus[] = ["done", "declined"];

// Explicit, single source of truth for what status changes are legal.
// Permissive by design (any status -> any other status, but never a no-op
// self-transition): the owner board's Kanban drag-and-drop and 1-6
// keyboard shortcuts (P5.2/P5.5) let the owner jump directly to any column,
// so this isn't a linear workflow to enforce — it exists so "no-op" and
// "unknown status" are rejected in one place, and so a real workflow
// restriction could be added later without touching every call site.
export const ALLOWED_TRANSITIONS: Record<WorkItemStatus, WorkItemStatus[]> = Object.fromEntries(
  ALL_STATUSES.map((status) => [status, ALL_STATUSES.filter((candidate) => candidate !== status)]),
) as Record<WorkItemStatus, WorkItemStatus[]>;

export function isTransitionAllowed(from: WorkItemStatus, to: WorkItemStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export class InvalidTransitionError extends Error {
  constructor(
    public readonly from: WorkItemStatus,
    public readonly to: WorkItemStatus,
  ) {
    super(`Cannot transition work item from "${from}" to "${to}".`);
    this.name = "InvalidTransitionError";
  }
}

export async function transitionWorkItemStatus(id: string, toStatus: WorkItemStatus, actor: string) {
  const updated = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(workItems)
      .where(and(eq(workItems.id, id), isNull(workItems.deletedAt)));
    if (!current) return null;

    if (!isTransitionAllowed(current.status, toStatus)) {
      throw new InvalidTransitionError(current.status, toStatus);
    }

    const closing = CLOSED_STATUSES.includes(toStatus);
    const reopening = CLOSED_STATUSES.includes(current.status) && !closing;

    const [row] = await tx
      .update(workItems)
      .set({
        status: toStatus,
        updatedAt: new Date(),
        closedAt: closing ? new Date() : reopening ? null : current.closedAt,
      })
      .where(eq(workItems.id, id))
      .returning();

    await tx.insert(activityEvents).values({
      workItemId: id,
      type: "status_change",
      actor,
      fromValue: current.status,
      toValue: toStatus,
    });

    return row;
  });

  if (updated) {
    // Best-effort, outside the transaction (already committed) and never
    // allowed to fail the status change itself — a broken email provider
    // shouldn't block triage.
    try {
      await maybeSendStatusChangeEmail(updated);
    } catch {
      // swallowed deliberately; see comment above.
    }
  }

  return updated;
}
