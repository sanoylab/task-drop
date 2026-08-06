import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { activityEvents } from "@/db/schema";

export async function listActivityEvents(workItemId: string) {
  return db.query.activityEvents.findMany({
    where: and(eq(activityEvents.workItemId, workItemId), isNull(activityEvents.deletedAt)),
    orderBy: [asc(activityEvents.createdAt)],
  });
}

// Re-exported for existing server-side importers — see activityLabels.ts
// for why client components must import describeActivityEvent from there
// directly instead of through this module.
export { describeActivityEvent, type ActivityEventLike } from "./activityLabels";
