import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { activityEvents } from "@/db/schema";

export async function listActivityEvents(workItemId: string) {
  return db.query.activityEvents.findMany({
    where: and(eq(activityEvents.workItemId, workItemId), isNull(activityEvents.deletedAt)),
    orderBy: [asc(activityEvents.createdAt)],
  });
}

export type ActivityEventLike = {
  type: string;
  actor: string;
  fromValue: string | null;
  toValue: string | null;
};

// Interleaved with comments in a single timeline later (P6.1); kept as a
// plain function so both the render and Vitest can use it directly.
export function describeActivityEvent(event: ActivityEventLike): string {
  if (event.type === "status_change") {
    return `${event.actor} changed status from ${event.fromValue ?? "?"} to ${event.toValue ?? "?"}`;
  }
  if (event.type === "created") {
    return `${event.actor} created this item`;
  }
  return `${event.actor} — ${event.type}`;
}
