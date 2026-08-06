// These cover the *s3* driver end to end against the local MinIO. The
// default driver is now "postgres" (bytes in the database, no S3 account),
// covered separately in postgres.test.ts — so pin the driver here rather
// than let the default decide which backend this file is testing.
process.env.STORAGE_DRIVER = "s3";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it } from "vitest";
import { getS3Bucket, getS3Client } from "./client";
import { generateStorageKey, getPresignedDownloadUrl, getPresignedUploadUrl } from "./presign";

describe("presigned storage URLs", () => {
  const createdKeys: string[] = [];

  afterEach(async () => {
    while (createdKeys.length) {
      const key = createdKeys.pop();
      if (key) await (await getS3Client()).send(new DeleteObjectCommand({ Bucket: getS3Bucket(), Key: key }));
    }
  });

  it("generates unique keys", () => {
    expect(generateStorageKey()).not.toBe(generateStorageKey());
  });

  it("round-trips an upload through a presigned PUT and GET against real storage", async () => {
    const key = generateStorageKey();
    createdKeys.push(key);
    const body = `hello from a test — ${key}`;

    const uploadUrl = await getPresignedUploadUrl(key, "text/plain");
    const putResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body,
    });
    expect(putResponse.ok).toBe(true);

    const downloadUrl = await getPresignedDownloadUrl(key);
    const getResponse = await fetch(downloadUrl);
    expect(getResponse.ok).toBe(true);
    expect(await getResponse.text()).toBe(body);
  });

  it("rejects a GET on a key that was never uploaded", async () => {
    const key = generateStorageKey();
    const downloadUrl = await getPresignedDownloadUrl(key);
    const getResponse = await fetch(downloadUrl);
    expect(getResponse.ok).toBe(false);
  });
});
