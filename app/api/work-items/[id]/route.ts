import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { canAccessWorkItem, requireProjectAccess } from "@/lib/auth/access";
import { getOwnerSession } from "@/lib/auth/session";
import { updateWorkItemInputSchema } from "@/lib/workItems/schemas";
import { getWorkItem, updateWorkItem } from "@/lib/workItems/service";
import { listAttachmentsByWorkItem } from "@/lib/uploads/service";

// Dual-role, same pattern as the comments route: the client's request detail
// panel reads this too, so it is gated by requireProjectAccess rather than
// getOwnerSession. canAccessWorkItem adds the per-item check that
// requireProjectAccess alone cannot — a canViewAllItems=false client must not
// read an item submitted through somebody else's link. 404 rather than 403, so
// the response never confirms an item exists.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workItem = await getWorkItem(id);
  if (!workItem) return apiError(404, "Not found.");

  const access = await requireProjectAccess(workItem.projectId);
  if (!access || !canAccessWorkItem(access, workItem)) return apiError(404, "Not found.");

  // The owner's side panel had no way to see the item's own submitted
  // attachments (only comment-thread attachments, via CommentThread) —
  // surfaced while wiring P6.5's lightbox. See docs/decisions.md.
  const attachments = await listAttachmentsByWorkItem(id);
  return NextResponse.json({ workItem, attachments });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = updateWorkItemInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid work item details.");
  }

  const workItem = await updateWorkItem(id, parsed.data);
  if (!workItem) return apiError(404, "Work item not found.");

  return NextResponse.json({ workItem });
}
