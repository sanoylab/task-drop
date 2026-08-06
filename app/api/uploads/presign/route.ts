import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireProjectAccess } from "@/lib/auth/access";
import { isExecutableContentType, MAX_ATTACHMENT_SIZE_BYTES } from "@/lib/uploads/limits";
import { presignUploadInputSchema } from "@/lib/uploads/schemas";
import { createPendingUpload } from "@/lib/uploads/service";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = presignUploadInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid upload request.");
  }

  // Reached by both the owner (attaching files while commenting) and,
  // once Phase 4 ships, anonymous clients via their share-link cookie —
  // hence requireProjectAccess rather than getOwnerSession directly. 404,
  // not 401: an anonymous caller shouldn't learn whether projectId exists.
  const access = await requireProjectAccess(parsed.data.projectId);
  if (!access) return apiError(404, "Not found.");

  if (parsed.data.sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    return apiError(400, "File is too large.");
  }
  if (isExecutableContentType(parsed.data.contentType)) {
    return apiError(400, "File type not allowed.");
  }

  const { attachment, uploadUrl } = await createPendingUpload(parsed.data);
  return NextResponse.json({ attachment, uploadUrl }, { status: 201 });
}
