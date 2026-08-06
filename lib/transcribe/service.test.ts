import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachments, projects } from "@/db/schema";
import { db } from "@/lib/db/client";

const mockTranscribe = vi.fn();
vi.mock("./index", () => ({
  getTranscriptionProvider: () => ({ transcribe: mockTranscribe }),
}));

const { markTranscriptionPending, runTranscription } = await import("./service");

describe("lib/transcribe/service", () => {
  const createdProjectIds: string[] = [];

  afterEach(async () => {
    vi.clearAllMocks();
    while (createdProjectIds.length) {
      const id = createdProjectIds.pop();
      if (!id) continue;
      await db.delete(attachments).where(eq(attachments.projectId, id));
      await db.delete(projects).where(eq(projects.id, id));
    }
  });

  async function createAudioAttachment() {
    const [project] = await db
      .insert(projects)
      .values({ name: `Test ${randomUUID()}`, code: `T${randomUUID().slice(0, 8).toUpperCase()}` })
      .returning();
    createdProjectIds.push(project.id);

    const [attachment] = await db
      .insert(attachments)
      .values({
        projectId: project.id,
        kind: "audio",
        fileName: "voice-memo",
        contentType: "audio/webm",
        sizeBytes: 1234,
        storageKey: randomUUID(),
        uploadStatus: "complete",
      })
      .returning();
    return attachment;
  }

  it("markTranscriptionPending sets transcriptStatus to pending", async () => {
    const attachment = await createAudioAttachment();
    await markTranscriptionPending(attachment.id);
    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.transcriptStatus).toBe("pending");
  });

  it("stores the transcript text and marks done on a successful provider call", async () => {
    mockTranscribe.mockResolvedValueOnce({ text: "hello from the transcript" });
    const attachment = await createAudioAttachment();

    await runTranscription(attachment.id);

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.transcriptStatus).toBe("done");
    expect(updated?.transcriptText).toBe("hello from the transcript");
    expect(mockTranscribe).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: "audio/webm", downloadUrl: expect.any(String) }),
    );
  });

  it("marks failed when the provider throws (e.g. the no-op default)", async () => {
    mockTranscribe.mockRejectedValueOnce(new Error("no provider configured"));
    const attachment = await createAudioAttachment();

    await runTranscription(attachment.id);

    const updated = await db.query.attachments.findFirst({ where: eq(attachments.id, attachment.id) });
    expect(updated?.transcriptStatus).toBe("failed");
    expect(updated?.transcriptText).toBeNull();
  });

  it("does nothing for a nonexistent attachment id", async () => {
    await expect(runTranscription(randomUUID())).resolves.toBeUndefined();
    expect(mockTranscribe).not.toHaveBeenCalled();
  });
});
