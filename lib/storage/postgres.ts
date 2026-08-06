import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachmentBlobs } from "@/db/schema";

// The object store, when STORAGE_DRIVER=postgres: file bytes live in the
// database that is already running, so a deployment needs no S3-compatible
// service at all. Only this module and the /api/storage route ever read or
// write the bytes.
export async function putStoredObject(input: {
  key: string;
  contentType: string;
  data: Buffer;
}): Promise<void> {
  await db
    .insert(attachmentBlobs)
    .values({
      storageKey: input.key,
      contentType: input.contentType,
      sizeBytes: input.data.byteLength,
      data: input.data,
    })
    // A retried upload of the same key overwrites rather than 409s, matching
    // how an S3 PUT to an existing key behaves.
    .onConflictDoUpdate({
      target: attachmentBlobs.storageKey,
      set: {
        contentType: input.contentType,
        sizeBytes: input.data.byteLength,
        data: input.data,
      },
    });
}

export async function getStoredObject(
  key: string,
): Promise<{ contentType: string; data: Buffer } | null> {
  const row = await db.query.attachmentBlobs.findFirst({
    where: eq(attachmentBlobs.storageKey, key),
  });
  if (!row) return null;
  return { contentType: row.contentType, data: row.data };
}

export async function deleteStoredObject(key: string): Promise<void> {
  await db.delete(attachmentBlobs).where(eq(attachmentBlobs.storageKey, key));
}
