import { randomUUID } from "node:crypto";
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
//
// The s3 pieces are imported dynamically inside the s3 branch, never at module
// scope: a static import would pull in @aws-sdk (and its env validation) on
// every route that touches storage, breaking builds that have no S3 configured
// because they don't use it.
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

async function s3Presign(key: string, method: "put" | "get", contentType?: string): Promise<string> {
  const [{ getS3Client, getS3Bucket }, { GetObjectCommand, PutObjectCommand }, { getSignedUrl }] =
    await Promise.all([
      import("./client"),
      import("@aws-sdk/client-s3"),
      import("@aws-sdk/s3-request-presigner"),
    ]);

  const client = await getS3Client();
  const Bucket = getS3Bucket();

  const command =
    method === "put"
      ? new PutObjectCommand({ Bucket, Key: key, ContentType: contentType })
      : new GetObjectCommand({ Bucket, Key: key });

  return getSignedUrl(client, command, {
    expiresIn: method === "put" ? UPLOAD_URL_TTL_SECONDS : DOWNLOAD_URL_TTL_SECONDS,
  });
}

export async function getPresignedUploadUrl(key: string, contentType: string): Promise<string> {
  if (storageDriver() === "postgres") {
    return buildSignedStorageUrl(key, "PUT", UPLOAD_URL_TTL_SECONDS);
  }
  return s3Presign(key, "put", contentType);
}

// Objects are never public — every read goes through a short-lived signed URL
// generated per request, whichever driver is in use.
export async function getPresignedDownloadUrl(key: string): Promise<string> {
  if (storageDriver() === "postgres") {
    return buildSignedStorageUrl(key, "GET", DOWNLOAD_URL_TTL_SECONDS);
  }
  return s3Presign(key, "get");
}
