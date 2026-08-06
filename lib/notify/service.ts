import { asc, inArray, isNull } from "drizzle-orm";
import { notificationEvents } from "@/db/schema";
import { db } from "@/lib/db/client";
import { getNotifier } from "./index";

const COALESCE_WINDOW_MS = 3 * 60 * 1000;

export type NotificationType = (typeof notificationEvents.$inferInsert)["type"];

// SPEC.md: "fired on new item and new client comment." Just inserts a
// pending row — the actual send happens in flushPendingNotifications,
// called from a cron route, not inline here. Route handlers decide whether
// to queue at all (e.g. only for client-originated events, not the owner's
// own quick-add item or own comment).
export async function queueNotification(input: { projectId: string; type: NotificationType; message: string }) {
  await db.insert(notificationEvents).values(input);
}

// CLAUDE.md: "No in-process state... live in Postgres, not in memory."
// Coalescing can't use an in-memory timer across cold serverless
// invocations, so it's pure DB-timestamp math instead: group all pending
// (sentAt IS NULL) events by project, and only actually send once the
// OLDEST pending event for that project has been waiting at least
// COALESCE_WINDOW_MS — letting a burst of events (several client comments
// in a row) accumulate into one message rather than firing on the very
// first one. Meant to be called on a schedule (see vercel.json's cron).
export async function flushPendingNotifications(): Promise<number> {
  const pending = await db.query.notificationEvents.findMany({
    where: isNull(notificationEvents.sentAt),
    orderBy: [asc(notificationEvents.createdAt)],
  });
  if (pending.length === 0) return 0;

  const byProject = new Map<string, typeof pending>();
  for (const event of pending) {
    const list = byProject.get(event.projectId) ?? [];
    list.push(event);
    byProject.set(event.projectId, list);
  }

  const notifier = getNotifier();
  const now = Date.now();
  let sentCount = 0;

  for (const events of byProject.values()) {
    const oldest = events[0];
    if (now - oldest.createdAt.getTime() < COALESCE_WINDOW_MS) continue;

    const message =
      events.length === 1 ? events[0].message : `${events.length} updates:\n${events.map((e) => `- ${e.message}`).join("\n")}`;

    await notifier.send(message);

    await db
      .update(notificationEvents)
      .set({ sentAt: new Date() })
      .where(inArray(notificationEvents.id, events.map((e) => e.id)));
    sentCount += events.length;
  }

  return sentCount;
}
