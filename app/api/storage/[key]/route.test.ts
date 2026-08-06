// The postgres storage driver is the default, but pin it so this file is
// unambiguous about which backend it covers.
process.env.STORAGE_DRIVER = "postgres";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { attachmentBlobs } from "@/db/schema";

const { GET, PUT } = await import("./route");
const { buildSignedStorageUrl } = await import("@/lib/storage/signing");

function params(key: string) {
  return { params: Promise.resolve({ key }) };
}

// The signed URL is same-origin and relative; requests need an absolute one.
function absolute(url: string) {
  return `http://localhost:3000${url}`;
}

describe("/api/storage/[key] — the postgres object store", () => {
  const keys: string[] = [];

  beforeAll(() => {
    process.env.SESSION_SECRET ||= "test-secret-for-storage-signing";
  });

  afterEach(async () => {
    while (keys.length) {
      const key = keys.pop()!;
      await db.delete(attachmentBlobs).where(eq(attachmentBlobs.storageKey, key));
    }
  });

  async function put(key: string, body: Buffer, contentType = "image/png") {
    const url = absolute(buildSignedStorageUrl(key, "PUT", 300));
    // Buffer isn't a BodyInit in the DOM lib types; a view over the same bytes is.
    return PUT(
      new Request(url, { method: "PUT", body: new Uint8Array(body), headers: { "content-type": contentType } }),
      params(key),
    );
  }

  it("round-trips bytes through a signed PUT and GET", async () => {
    const key = randomUUID();
    keys.push(key);
    const payload = Buffer.from("hello from a pasted screenshot");

    const putResponse = await put(key, payload);
    expect(putResponse.status).toBe(200);

    const getResponse = await GET(
      new Request(absolute(buildSignedStorageUrl(key, "GET", 300))),
      params(key),
    );
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await getResponse.arrayBuffer()).toString()).toBe(payload.toString());
  });

  // The whole security model of this route is the signature — without it, an
  // unauthenticated URL would read or overwrite any object.
  it("refuses an unsigned or wrongly signed PUT", async () => {
    const key = randomUUID();
    const unsigned = await PUT(
      new Request(absolute(`/api/storage/${key}`), { method: "PUT", body: new Uint8Array(Buffer.from("x")) }),
      params(key),
    );
    expect(unsigned.status).toBe(403);

    // A signature minted for a different key must not work here either.
    const wrongKey = buildSignedStorageUrl(randomUUID(), "PUT", 300);
    const swapped = await PUT(
      new Request(absolute(wrongKey.replace(/\/api\/storage\/[^?]+/, `/api/storage/${key}`)), {
        method: "PUT",
        body: Buffer.from("x"),
      }),
      params(key),
    );
    expect(swapped.status).toBe(403);
  });

  it("refuses an unsigned GET", async () => {
    const key = randomUUID();
    keys.push(key);
    await put(key, Buffer.from("secret"));

    const response = await GET(new Request(absolute(`/api/storage/${key}`)), params(key));
    expect(response.status).toBe(403);
  });

  it("refuses an expired signature", async () => {
    const key = randomUUID();
    keys.push(key);
    await put(key, Buffer.from("secret"));

    const response = await GET(
      new Request(absolute(buildSignedStorageUrl(key, "GET", -1))),
      params(key),
    );
    expect(response.status).toBe(403);
  });

  it("404s a key that was never uploaded", async () => {
    const key = randomUUID();
    const response = await GET(
      new Request(absolute(buildSignedStorageUrl(key, "GET", 300))),
      params(key),
    );
    expect(response.status).toBe(404);
  });

  it("overwrites on a repeated PUT rather than failing, like an S3 PUT", async () => {
    const key = randomUUID();
    keys.push(key);
    await put(key, Buffer.from("first"));
    const second = await put(key, Buffer.from("second"), "text/plain");
    expect(second.status).toBe(200);

    const getResponse = await GET(
      new Request(absolute(buildSignedStorageUrl(key, "GET", 300))),
      params(key),
    );
    expect(Buffer.from(await getResponse.arrayBuffer()).toString()).toBe("second");
    expect(getResponse.headers.get("Content-Type")).toBe("text/plain");
  });
});
