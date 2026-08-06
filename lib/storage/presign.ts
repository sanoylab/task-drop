import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client, S3_BUCKET } from "./client";
import { buildSignedStorageUrl } from "./signing";

const UPLOAD_URL_TTL_SECONDS = 60 * 5;
const DOWNLOAD_URL_TTL_SECONDS = 60 * 5;

// Two backends behind one interface, chosen by env so nothing outside
// lib/storage/ knows which is in use (CLAUDE.md's portability rule):
//
//   postgres (default) — bytes in the database this app already needs. No
//                        object-storage account, works on Vercel, included in
//                        the database's own backups.
//   s3                 — any S3-compatible store (R2, B2, MinIO, Supabase).
//
// Both return a URL the browser can PUT to or GET from without a session, so
// lib/uploads/client.ts is identical either way.
export type StorageDriver = "postgres" | "s3";

export function storageDriver(): StorageDriver {
  return process.env.STORAGE_DRIVER === "s3" ? "s3" : "postgres";
}

// Random, never derived from the original filename — SPEC.md's upload
// pipeline requirement (avoids path traversal / collisions / leaking the
// original name in the storage layer).
export function generateStorageKey(): string {
  return randomUUID();
}

export async function getPresignedUploadUrl(key: string, contentType: string): Promise<string> {
  if (storageDriver() === "postgres") {
    return buildSignedStorageUrl(key, "PUT", UPLOAD_URL_TTL_SECONDS);
  }

  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3Client, command, { expiresIn: UPLOAD_URL_TTL_SECONDS });
}

// Objects are never public — every read goes through a short-lived signed URL
// generated per request, whichever driver is in use.
export async function getPresignedDownloadUrl(key: string): Promise<string> {
  if (storageDriver() === "postgres") {
    return buildSignedStorageUrl(key, "GET", DOWNLOAD_URL_TTL_SECONDS);
  }

  const command = new GetObjectCommand({ Bucket: S3_BUCKET, Key: key });
  return getSignedUrl(s3Client, command, { expiresIn: DOWNLOAD_URL_TTL_SECONDS });
}
