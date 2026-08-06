// The regression this file exists for: `next build` failed with
// "S3_ENDPOINT is not set" while collecting page data for a download route on
// a deployment that correctly had no S3 configured, because lib/storage/client
// validated S3_* at module scope and presign imported it statically.
//
// So: strip every S3_* variable BEFORE importing anything from lib/storage.
for (const key of Object.keys(process.env)) {
  if (key.startsWith("S3_") || key.startsWith("NEXT_PUBLIC_S3_")) delete process.env[key];
}
process.env.STORAGE_DRIVER = "postgres";
process.env.SESSION_SECRET ||= "test-secret-for-storage-signing";

import { describe, expect, it } from "vitest";

const { generateStorageKey, getPresignedDownloadUrl, getPresignedUploadUrl, storageDriver } =
  await import("./presign");

describe("postgres storage driver with no S3 configuration at all", () => {
  it("confirms the test really is running without S3 env vars", () => {
    expect(process.env.S3_ENDPOINT).toBeUndefined();
    expect(process.env.S3_BUCKET).toBeUndefined();
    expect(storageDriver()).toBe("postgres");
  });

  // Importing the module at all used to throw. If this file loads, that's
  // already the core of the fix — these assertions cover the rest.
  it("issues an upload URL without touching S3", async () => {
    const url = await getPresignedUploadUrl(generateStorageKey(), "image/png");
    expect(url).toMatch(/^\/api\/storage\//);
    expect(url).toContain("sig=");
    expect(url).toContain("exp=");
  });

  it("issues a download URL without touching S3", async () => {
    const url = await getPresignedDownloadUrl(generateStorageKey());
    expect(url).toMatch(/^\/api\/storage\//);
  });

  it("still generates unique keys", () => {
    expect(generateStorageKey()).not.toBe(generateStorageKey());
  });
});
