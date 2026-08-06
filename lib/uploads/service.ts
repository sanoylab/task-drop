import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachments } from "@/db/schema";
import { generateStorageKey, getPresignedUploadUrl } from "@/lib/storage/presign";
import { classifyAttachmentKind } from "./limits";
import type { CompleteUploadInput, PresignUploadInput } from "./schemas";

// Phase 1 of the two-phase upload flow (SPEC.md): create the `attachments`
// row with uploadStatus=pending and a random storage key *before* the bytes
// exist in object storage, then hand back a presigned PUT URL for the
// browser to upload directly to. P3.3's /complete route flips the status
// once the upload actually finishes.
export async function createPendingUpload(input: PresignUploadInput) {
  const storageKey = generateStorageKey();
  const [attachment] = await db
    .insert(attachments)
    .values({
      projectId: input.projectId,
      kind: classifyAttachmentKind(input.contentType),
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      storageKey,
      uploadStatus: "pending",
    })
    .returning();

  const uploadUrl = await getPresignedUploadUrl(storageKey, input.contentType);
  return { attachment, uploadUrl };
}

export async function getAttachment(id: string) {
  return db.query.attachments.findFirst({
    where: and(eq(attachments.id, id), isNull(attachments.deletedAt)),
  });
}

// Phase 2 of the two-phase upload flow: the browser finished the presigned
// PUT, so flip the row to complete and record whatever real
// dimensions/duration the client measured after decoding the file.
export async function completeUpload(id: string, input: Omit<CompleteUploadInput, "id">) {
  const [attachment] = await db
    .update(attachments)
    .set({
      uploadStatus: "complete",
      ...(input.width !== undefined ? { width: input.width } : {}),
      ...(input.height !== undefined ? { height: input.height } : {}),
      ...(input.durationSeconds !== undefined ? { durationSeconds: input.durationSeconds } : {}),
    })
    .where(and(eq(attachments.id, id), isNull(attachments.deletedAt)))
    .returning();
  return attachment;
}

const STALE_PENDING_THRESHOLD_MS = 24 * 60 * 60 * 1000;

// SPEC.md says the daily cleanup route "deletes rows stuck in pending" —
// soft-deleted here, not hard-deleted, per CLAUDE.md's blanket no-hard-delete
// rule (see decisions log). A row stuck pending this long means the browser
// never finished (or never started) the PUT, so there's nothing in object
// storage to clean up alongside it.
export async function cleanupStalePendingUploads(): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_PENDING_THRESHOLD_MS);
  const deleted = await db
    .update(attachments)
    .set({ deletedAt: new Date() })
    .where(
      and(eq(attachments.uploadStatus, "pending"), isNull(attachments.deletedAt), lt(attachments.createdAt, cutoff)),
    )
    .returning({ id: attachments.id });
  return deleted.length;
}
