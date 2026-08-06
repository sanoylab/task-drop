import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireProjectAccess } from "@/lib/auth/access";
import { getPresignedDownloadUrl } from "@/lib/storage/presign";
import { getAttachment } from "@/lib/uploads/service";

// The stable link the UI renders ("show a download link" — SPEC.md). The
// bucket is never public, so this redirects to a fresh short-lived
// presigned GET generated on every request rather than exposing (or
// caching) a direct object URL.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const attachment = await getAttachment(id);
  if (!attachment) return apiError(404, "Not found.");

  const access = await requireProjectAccess(attachment.projectId);
  if (!access) return apiError(404, "Not found.");

  const url = await getPresignedDownloadUrl(attachment.storageKey);
  return NextResponse.redirect(url);
}
