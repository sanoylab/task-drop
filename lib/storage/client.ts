import type { S3Client } from "@aws-sdk/client-s3";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// Provider-agnostic: driven entirely by env vars, works unchanged against
// MinIO (local), R2, Supabase Storage, or B2. No file outside lib/storage/
// may import @aws-sdk/client-s3 directly — see CLAUDE.md's portability
// hosting constraint.
//
// Everything here is lazy, and deliberately so. This used to construct the
// client and read S3_* at module scope, which meant simply importing
// lib/storage/presign (as every upload and download route does) threw
// "S3_ENDPOINT is not set" — even with STORAGE_DRIVER=postgres, which never
// touches S3. That broke `next build` at the page-data collection step on any
// deployment that correctly had no S3 credentials configured.
//
// The dynamic import also keeps @aws-sdk out of the bundle entirely when the
// postgres driver is in use.
let cached: S3Client | null = null;

export async function getS3Client(): Promise<S3Client> {
  if (cached) return cached;

  const { S3Client: Ctor } = await import("@aws-sdk/client-s3");
  cached = new Ctor({
    endpoint: requireEnv("S3_ENDPOINT"),
    region: process.env.S3_REGION || "auto",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: {
      accessKeyId: requireEnv("S3_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("S3_SECRET_ACCESS_KEY"),
    },
  });
  return cached;
}

export function getS3Bucket(): string {
  return requireEnv("S3_BUCKET");
}

// Test seam: the S3 client caches its config, so a test that changes S3_* env
// vars needs the next call to rebuild it.
export function resetS3ClientForTests(): void {
  cached = null;
}
