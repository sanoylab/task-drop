import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { MAX_ATTACHMENT_SIZE_BYTES } from "@/lib/uploads/limits";
import { getStoredObject, putStoredObject } from "@/lib/storage/postgres";
import { storageDriver } from "@/lib/storage/presign";
import { verifySignedStorageUrl } from "@/lib/storage/signing";

// The object store itself, for STORAGE_DRIVER=postgres. Stands in for the
// bucket an S3 presigned URL would point at: no session required, authority
// comes entirely from the HMAC signature in the query string, which is scoped
// to one key, one method, and an expiry.
//
// Deliberately does NOT call requireProjectAccess: the browser PUTs here from
// an anonymous client submit form before any work item exists, exactly as it
// would PUT to S3. Access control lives on the routes that hand out these
// URLs (/api/uploads/presign and /api/attachments/[id]/download, both gated by
// requireProjectAccess).

function unavailable() {
  return apiError(404, "Not found.");
}

export async function PUT(request: Request, { params }: { params: Promise<{ key: string }> }) {
  if (storageDriver() !== "postgres") return unavailable();

  const { key } = await params;
  const url = new URL(request.url);
  if (!verifySignedStorageUrl(key, "PUT", url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return apiError(403, "This upload link is invalid or has expired.");
  }

  const body = await request.arrayBuffer();
  // The signature says "you may write this key", not "you may write anything".
  // Vercel caps a request body at 4.5 MB before this runs, but a self-hosted
  // deployment has no such ceiling, so the limit is enforced here too.
  if (body.byteLength > MAX_ATTACHMENT_SIZE_BYTES) {
    return apiError(413, "File is too large.");
  }

  await putStoredObject({
    key,
    contentType: request.headers.get("content-type") ?? "application/octet-stream",
    data: Buffer.from(body),
  });

  return new NextResponse(null, { status: 200 });
}

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  if (storageDriver() !== "postgres") return unavailable();

  const { key } = await params;
  const url = new URL(request.url);
  if (!verifySignedStorageUrl(key, "GET", url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return apiError(403, "This link is invalid or has expired.");
  }

  const object = await getStoredObject(key);
  if (!object) return apiError(404, "Not found.");

  return new NextResponse(new Uint8Array(object.data), {
    status: 200,
    headers: {
      "Content-Type": object.contentType,
      "Content-Length": String(object.data.byteLength),
      // Signed URLs are short-lived and per-request; a shared cache must never
      // hold on to one and serve it to someone else.
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
