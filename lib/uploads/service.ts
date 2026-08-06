import { db } from "@/lib/db/client";
import { attachments } from "@/db/schema";
import { generateStorageKey, getPresignedUploadUrl } from "@/lib/storage/presign";
import { classifyAttachmentKind } from "./limits";
import type { PresignUploadInput } from "./schemas";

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
