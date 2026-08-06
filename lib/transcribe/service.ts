import { eq } from "drizzle-orm";
import { attachments } from "@/db/schema";
import { db } from "@/lib/db/client";
import { getPresignedDownloadUrl } from "@/lib/storage/presign";
import { getTranscriptionProvider } from "./index";

export async function markTranscriptionPending(attachmentId: string) {
  await db.update(attachments).set({ transcriptStatus: "pending" }).where(eq(attachments.id, attachmentId));
}

// Runs the provider and stores the outcome. Isolated from the route so a
// future slow real provider can be moved onto next/server's `after()`
// without touching this function — see docs/decisions.md for why P3.7
// awaits it inline instead, given the no-op default and no queue.
export async function runTranscription(attachmentId: string): Promise<void> {
  const attachment = await db.query.attachments.findFirst({ where: eq(attachments.id, attachmentId) });
  if (!attachment) return;

  try {
    const provider = getTranscriptionProvider();
    const downloadUrl = await getPresignedDownloadUrl(attachment.storageKey);
    const { text } = await provider.transcribe({ downloadUrl, contentType: attachment.contentType });
    await db
      .update(attachments)
      .set({ transcriptStatus: "done", transcriptText: text })
      .where(eq(attachments.id, attachmentId));
  } catch {
    await db.update(attachments).set({ transcriptStatus: "failed" }).where(eq(attachments.id, attachmentId));
  }
}
