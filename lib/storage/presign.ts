import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client, S3_BUCKET } from "./client";

const UPLOAD_URL_TTL_SECONDS = 60 * 5;
const DOWNLOAD_URL_TTL_SECONDS = 60 * 5;

// Random, never derived from the original filename — SPEC.md's upload
// pipeline requirement (avoids path traversal / collisions / leaking the
// original name in the storage layer).
export function generateStorageKey(): string {
  return randomUUID();
}

export async function getPresignedUploadUrl(key: string, contentType: string): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3Client, command, { expiresIn: UPLOAD_URL_TTL_SECONDS });
}

// The bucket is never public — every read goes through a short-lived
// presigned URL generated per request.
export async function getPresignedDownloadUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({ Bucket: S3_BUCKET, Key: key });
  return getSignedUrl(s3Client, command, { expiresIn: DOWNLOAD_URL_TTL_SECONDS });
}
