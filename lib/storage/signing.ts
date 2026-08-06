import { createHmac, timingSafeEqual } from "node:crypto";

// The "postgres" storage driver has no object store to presign against, so it
// signs URLs that point back at this app's own /api/storage route. Same
// contract as an S3 presigned URL: a capability that expires, scoped to one
// key and one method, that the browser can use without an owner session.
//
// HMAC over SESSION_SECRET — the same secret already trusted to sign session
// cookies. No new secret to manage, and rotating it invalidates in-flight
// upload URLs, which is the correct behaviour.
function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set");
  return value;
}

export type StorageMethod = "PUT" | "GET";

function sign(key: string, method: StorageMethod, expiresAt: number): string {
  return createHmac("sha256", secret()).update(`${method}:${key}:${expiresAt}`).digest("base64url");
}

export function buildSignedStorageUrl(
  key: string,
  method: StorageMethod,
  ttlSeconds: number,
): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const signature = sign(key, method, expiresAt);
  const params = new URLSearchParams({ exp: String(expiresAt), sig: signature });
  return `/api/storage/${encodeURIComponent(key)}?${params.toString()}`;
}

export function verifySignedStorageUrl(
  key: string,
  method: StorageMethod,
  exp: string | null,
  sig: string | null,
): boolean {
  if (!exp || !sig) return false;

  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt)) return false;
  if (expiresAt * 1000 < Date.now()) return false;

  const expected = Buffer.from(sign(key, method, expiresAt));
  const provided = Buffer.from(sig);
  // Length check first: timingSafeEqual throws on a length mismatch.
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}
