import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { canAccessWorkItem, requireProjectAccess } from "@/lib/auth/access";
import { createCommentInputSchema } from "@/lib/comments/schemas";
import { createComment, listCommentsWithAttachments } from "@/lib/comments/service";
import { queueNotification } from "@/lib/notify/service";
import { getWorkItem } from "@/lib/workItems/service";

// Both roles read/write comments on an item, so this is gated by
// requireProjectAccess (same dual-role pattern as uploads/work-items)
// rather than getOwnerSession. canAccessWorkItem adds the per-item check
// requireProjectAccess alone can't: a canViewAllItems=false client shouldn't
// be able to comment on another submitter's item just by guessing its id.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: workItemId } = await params;
  const workItem = await getWorkItem(workItemId);
  if (!workItem) return apiError(404, "Not found.");

  const access = await requireProjectAccess(workItem.projectId);
  if (!access || !canAccessWorkItem(access, workItem)) return apiError(404, "Not found.");

  const commentList = await listCommentsWithAttachments(workItemId);
  return NextResponse.json({ comments: commentList });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: workItemId } = await params;
  const workItem = await getWorkItem(workItemId);
  if (!workItem) return apiError(404, "Not found.");

  const access = await requireProjectAccess(workItem.projectId);
  if (!access || !canAccessWorkItem(access, workItem)) return apiError(404, "Not found.");

  const body = await request.json().catch(() => null);
  const parsed = createCommentInputSchema.safeParse({ ...body, workItemId });
  if (!parsed.success) {
    return apiError(400, "Invalid comment.");
  }

  // The owner has no display-name field to draw from (env vars are just
  // OWNER_EMAIL/OWNER_PASSWORD_HASH) and there's only ever one owner, so a
  // fixed label is simpler than inventing one and avoids leaking the raw
  // email into client-visible comments.
  const authorName = access.role === "owner" ? "Owner" : parsed.data.authorName?.trim();
  if (!authorName) {
    return apiError(400, "Missing author name.");
  }

  const comment = await createComment(parsed.data, { name: authorName, type: access.role }, workItem.projectId);

  // SPEC.md: "fired on new item and new client comment" — only a client's
  // own comment, not the owner replying to their own thread.
  if (access.role === "client") {
    await queueNotification({
      projectId: workItem.projectId,
      type: "new_comment",
      message: `New comment on ${workItem.shortRef}: "${parsed.data.body.slice(0, 140)}"`,
    });
  }

  return NextResponse.json({ comment }, { status: 201 });
}
