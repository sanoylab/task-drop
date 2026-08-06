import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";
import { activityEvents, projects, workItemSearch, workItems } from "@/db/schema";
import { createWorkItem } from "./service";
import {
  ALLOWED_TRANSITIONS,
  InvalidTransitionError,
  isTransitionAllowed,
  transitionWorkItemStatus,
  type WorkItemStatus,
} from "./transitions";

const ALL_STATUSES: WorkItemStatus[] = [
  "new",
  "in_progress",
  "needs_info",
  "ready_to_test",
  "done",
  "declined",
];

describe("ALLOWED_TRANSITIONS", () => {
  it("covers every status", () => {
    expect(Object.keys(ALLOWED_TRANSITIONS).sort()).toEqual([...ALL_STATUSES].sort());
  });

  it("never allows a status to transition to itself", () => {
    for (const status of ALL_STATUSES) {
      expect(ALLOWED_TRANSITIONS[status]).not.toContain(status);
    }
  });

  it("allows every other status as a target", () => {
    for (const status of ALL_STATUSES) {
      const others = ALL_STATUSES.filter((s) => s !== status);
      expect(ALLOWED_TRANSITIONS[status].sort()).toEqual(others.sort());
    }
  });
});

describe("isTransitionAllowed", () => {
  it("rejects a self-transition", () => {
    expect(isTransitionAllowed("new", "new")).toBe(false);
  });

  it("allows a real transition", () => {
    expect(isTransitionAllowed("new", "in_progress")).toBe(true);
  });
});

describe("transitionWorkItemStatus", () => {
  const createdProjectIds: string[] = [];

  afterEach(async () => {
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      const items = await db.select({ id: workItems.id }).from(workItems).where(eq(workItems.projectId, id));
      for (const item of items) {
        await db.delete(activityEvents).where(eq(activityEvents.workItemId, item.id));
        await db.delete(workItemSearch).where(eq(workItemSearch.workItemId, item.id));
      }
      await db.delete(workItems).where(eq(workItems.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createTestItem() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    return createWorkItem({ projectId: project.id, title: "Test item", type: "bug" });
  }

  it("updates status and writes an activity event", async () => {
    const item = await createTestItem();
    const updated = await transitionWorkItemStatus(item.id, "in_progress", "owner@example.com");
    expect(updated?.status).toBe("in_progress");

    const events = await db
      .select()
      .from(activityEvents)
      .where(eq(activityEvents.workItemId, item.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "status_change",
      actor: "owner@example.com",
      fromValue: "new",
      toValue: "in_progress",
    });
  });

  it("sets closedAt when moving to done, clears it when reopened", async () => {
    const item = await createTestItem();
    const closed = await transitionWorkItemStatus(item.id, "done", "owner@example.com");
    expect(closed?.closedAt).not.toBeNull();

    const reopened = await transitionWorkItemStatus(item.id, "in_progress", "owner@example.com");
    expect(reopened?.closedAt).toBeNull();
  });

  it("rejects a self-transition and writes no activity event", async () => {
    const item = await createTestItem();
    await expect(transitionWorkItemStatus(item.id, "new", "owner@example.com")).rejects.toThrow(
      InvalidTransitionError,
    );

    const events = await db
      .select()
      .from(activityEvents)
      .where(eq(activityEvents.workItemId, item.id));
    expect(events).toHaveLength(0);
  });

  it("returns null for a nonexistent work item", async () => {
    const result = await transitionWorkItemStatus(
      "00000000-0000-0000-0000-000000000000",
      "in_progress",
      "owner@example.com",
    );
    expect(result).toBeNull();
  });

  // P6.3: transitioning into ready_to_test/done best-effort emails the
  // submitter (console sender by default — no RESEND_API_KEY in this repo's
  // .env.local). Spying on console.log rather than mocking lib/email
  // exercises the real wiring transitionWorkItemStatus -> getEmailSender()
  // end to end, not just that some function got called.
  it("emails the submitter (console sender) when transitioning to done", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);
    const item = await createWorkItem({
      projectId: project.id,
      title: "Test item",
      type: "bug",
      submittedByEmail: "jordan@example.com",
    });

    await transitionWorkItemStatus(item.id, "done", "owner@example.com");

    expect(logSpy).toHaveBeenCalledOnce();
    const [line] = logSpy.mock.calls[0];
    expect(line).toContain("jordan@example.com");
    expect(line).toContain(item.shortRef);
    logSpy.mockRestore();
  });

  it("does not email when the item has no submittedByEmail", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const item = await createTestItem();

    await transitionWorkItemStatus(item.id, "done", "owner@example.com");

    expect(logSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });
});
