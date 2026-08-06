import { S3Client } from "@aws-sdk/client-s3";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// Provider-agnostic: driven entirely by env vars, works unchanged against
// MinIO (local), R2, Supabase Storage, or B2. No file outside lib/storage/
// may import @aws-sdk/client-s3 directly — see CLAUDE.md's portability
// hosting constraint.
export const s3Client = new S3Client({
  endpoint: requireEnv("S3_ENDPOINT"),
  region: process.env.S3_REGION || "auto",
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: {
    accessKeyId: requireEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: requireEnv("S3_SECRET_ACCESS_KEY"),
  },
});

export const S3_BUCKET = requireEnv("S3_BUCKET");
