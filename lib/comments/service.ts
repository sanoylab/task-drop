import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { attachments, comments, type commentAuthorTypeEnum } from "@/db/schema";
import { db } from "@/lib/db/client";
import { listAttachmentsByCommentIds } from "@/lib/uploads/service";
import type { CreateCommentInput } from "./schemas";

export async function listCommentsByWorkItem(workItemId: string) {
  return db.query.comments.findMany({
    where: and(eq(comments.workItemId, workItemId), isNull(comments.deletedAt)),
    orderBy: [asc(comments.createdAt)],
  });
}

// Used by the owner's side panel (P5.3/P6.1) — a client component fetching
// over the API, unlike the client-facing item detail page (a Server
// Component that already resolves comments and their attachments as two
// separate direct calls). Bundles both into one response so that one fetch
// covers it.
export async function listCommentsWithAttachments(workItemId: string) {
  const commentRows = await listCommentsByWorkItem(workItemId);
  const attachmentRows = await listAttachmentsByCommentIds(commentRows.map((comment) => comment.id));

  const byComment = new Map<string, typeof attachmentRows>();
  for (const attachment of attachmentRows) {
    if (!attachment.commentId) continue;
    const existing = byComment.get(attachment.commentId) ?? [];
    existing.push(attachment);
    byComment.set(attachment.commentId, existing);
  }

  return commentRows.map((comment) => ({ ...comment, attachments: byComment.get(comment.id) ?? [] }));
}

type CommentAuthor = {
  name: string;
  type: (typeof commentAuthorTypeEnum.enumValues)[number];
};

// SPEC.md: "Threaded comments on every item, with the same paste and voice
// capture as the submit form." Attachments are linked the same way P4.5's
// createWorkItem links them — inside the same transaction, scoped to
// `projectId` and still-unlinked, then a one-time search refresh for any
// transcript that finished before this comment existed.
export async function createComment(input: CreateCommentInput, author: CommentAuthor, projectId: string) {
  return db.transaction(async (tx) => {
    const [comment] = await tx
      .insert(comments)
      .values({
        workItemId: input.workItemId,
        authorName: author.name,
        authorType: author.type,
        body: input.body,
      })
      .returning();

    if (input.attachmentIds?.length) {
      const linked = await tx
        .update(attachments)
        .set({ workItemId: input.workItemId, commentId: comment.id })
        .where(
          and(
            inArray(attachments.id, input.attachmentIds),
            eq(attachments.projectId, projectId),
            isNull(attachments.workItemId),
          ),
        )
        .returning({ id: attachments.id });

      if (linked.length > 0) {
        await tx.execute(sql`select task_drop.refresh_work_item_search(${input.workItemId})`);
      }
    }

    return comment;
  });
}
