import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it } from "vitest";
import { s3Client, S3_BUCKET } from "./client";
import { generateStorageKey, getPresignedDownloadUrl, getPresignedUploadUrl } from "./presign";

describe("presigned storage URLs", () => {
  const createdKeys: string[] = [];

  afterEach(async () => {
    while (createdKeys.length) {
      const key = createdKeys.pop();
      if (key) await s3Client.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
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
