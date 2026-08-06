import { randomUUID } from "node:crypto";
import { eq, isNull } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notificationEvents, projects } from "@/db/schema";
import { db } from "@/lib/db/client";

const mockSend = vi.fn();
vi.mock("./index", () => ({
  getNotifier: () => ({ send: mockSend }),
}));

const { queueNotification, flushPendingNotifications } = await import("./service");

describe("lib/notify/service", () => {
  const createdProjectIds: string[] = [];

  beforeEach(async () => {
    // flushPendingNotifications() operates globally by design (matching
    // production), so any unsent row left behind by other test/e2e runs
    // against this shared dev DB would otherwise leak into these
    // assertions (extra send() calls, inflated sentCount). Pending rows
    // are a pure ephemeral queue, not meaningful data, so clearing unsent
    // ones before each test is safe and gives every test a clean slate.
    await db.delete(notificationEvents).where(isNull(notificationEvents.sentAt));
  });

  afterEach(async () => {
    vi.clearAllMocks();
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(notificationEvents).where(eq(notificationEvents.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestProject() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return project;
  }

  async function backdateEvent(id: string, msAgo: number) {
    await db
      .update(notificationEvents)
      .set({ createdAt: new Date(Date.now() - msAgo) })
      .where(eq(notificationEvents.id, id));
  }

  it("queueNotification inserts an unsent row", async () => {
    const project = await createTestProject();
    await queueNotification({ projectId: project.id, type: "new_item", message: "hello" });

    const rows = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    expect(rows).toHaveLength(1);
    expect(rows[0].sentAt).toBeNull();
    expect(rows[0].message).toBe("hello");
  });

  it("does not send while the oldest pending event is still within the coalesce window", async () => {
    const project = await createTestProject();
    await queueNotification({ projectId: project.id, type: "new_item", message: "fresh event" });

    await flushPendingNotifications();

    expect(mockSend).not.toHaveBeenCalled();
    const rows = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    expect(rows[0].sentAt).toBeNull();
  });

  it("sends and marks sent once the oldest pending event is past the coalesce window", async () => {
    const project = await createTestProject();
    await queueNotification({ projectId: project.id, type: "new_item", message: "old event" });
    const [row] = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    await backdateEvent(row.id, 4 * 60 * 1000);

    const sentCount = await flushPendingNotifications();

    expect(sentCount).toBe(1);
    expect(mockSend).toHaveBeenCalledWith("old event");
    const updated = await db.query.notificationEvents.findFirst({ where: eq(notificationEvents.id, row.id) });
    expect(updated?.sentAt).not.toBeNull();
  });

  it("coalesces multiple pending events for the same project into one message", async () => {
    const project = await createTestProject();
    await queueNotification({ projectId: project.id, type: "new_item", message: "first" });
    await queueNotification({ projectId: project.id, type: "new_comment", message: "second" });
    const rows = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, project.id) });
    for (const row of rows) await backdateEvent(row.id, 4 * 60 * 1000);

    const sentCount = await flushPendingNotifications();

    expect(sentCount).toBe(2);
    expect(mockSend).toHaveBeenCalledTimes(1);
    const [message] = mockSend.mock.calls[0];
    expect(message).toContain("2 updates");
    expect(message).toContain("first");
    expect(message).toContain("second");
  });

  it("handles multiple projects independently", async () => {
    const projectA = await createTestProject();
    const projectB = await createTestProject();
    await queueNotification({ projectId: projectA.id, type: "new_item", message: "a" });
    await queueNotification({ projectId: projectB.id, type: "new_item", message: "b" });
    const rowsA = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, projectA.id) });
    await backdateEvent(rowsA[0].id, 4 * 60 * 1000);
    // projectB's event stays fresh (within the window)

    const sentCount = await flushPendingNotifications();

    expect(sentCount).toBe(1);
    expect(mockSend).toHaveBeenCalledWith("a");
    const rowsB = await db.query.notificationEvents.findMany({ where: eq(notificationEvents.projectId, projectB.id) });
    expect(rowsB[0].sentAt).toBeNull();
  });
});
