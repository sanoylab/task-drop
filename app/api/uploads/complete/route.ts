import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireProjectAccess } from "@/lib/auth/access";
import { completeUploadInputSchema } from "@/lib/uploads/schemas";
import { completeUpload, getAttachment } from "@/lib/uploads/service";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = completeUploadInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid request.");
  }

  const existing = await getAttachment(parsed.data.id);
  if (!existing) return apiError(404, "Not found.");

  const access = await requireProjectAccess(existing.projectId);
  if (!access) return apiError(404, "Not found.");

  const { id, ...fields } = parsed.data;
  const attachment = await completeUpload(id, fields);
  return NextResponse.json({ attachment });
}
