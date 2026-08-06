import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireProjectAccess } from "@/lib/auth/access";
import { markTranscriptionPending, runTranscription } from "@/lib/transcribe/service";
import { getAttachment } from "@/lib/uploads/service";

// SPEC.md: "the client calls a POST /api/attachments/{id}/transcribe route
// which sets status to pending, calls the provider, and stores the text."
// Awaited inline rather than deferred via next/server's `after()`: the
// default (and only, so far) provider is the no-op, which resolves
// instantly, there's no queue to hand this off to (CLAUDE.md bans one), and
// this is already its own dedicated call the client makes *after* upload
// completes — it never blocks the upload/complete path itself. See
// docs/decisions.md if a slow real provider is ever added.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const attachment = await getAttachment(id);
  if (!attachment) return apiError(404, "Not found.");

  const access = await requireProjectAccess(attachment.projectId);
  if (!access) return apiError(404, "Not found.");

  if (attachment.kind !== "audio") return apiError(400, "Only audio attachments can be transcribed.");
  if (attachment.uploadStatus !== "complete") return apiError(400, "Upload is not complete yet.");

  await markTranscriptionPending(id);
  await runTranscription(id);

  const updated = await getAttachment(id);
  return NextResponse.json({ attachment: updated });
}
