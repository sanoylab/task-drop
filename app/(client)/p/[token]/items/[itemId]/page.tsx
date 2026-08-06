import { notFound } from "next/navigation";
import { AttachmentView } from "@/components/client/attachment-view";
import { CommentThread } from "@/components/client/comment-thread";
import { IdentityGate } from "@/components/client/identity-gate";
import { WelcomeLine } from "@/components/client/welcome-line";
import { resolveClientEntry } from "@/lib/accessLinks/entry";
import { canAccessWorkItem } from "@/lib/auth/access";
import { listCommentsByWorkItem } from "@/lib/comments/service";
import { listAttachmentsByCommentIds, listAttachmentsByWorkItem } from "@/lib/uploads/service";
import { listActivityEvents } from "@/lib/workItems/activity";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "@/lib/workItems/labels";
import { getWorkItem } from "@/lib/workItems/service";

export default async function ClientItemDetailPage({
  params,
}: {
  params: Promise<{ token: string; itemId: string }>;
}) {
  const { token, itemId } = await params;
  const { accessLink, project } = await resolveClientEntry(token);

  const item = await getWorkItem(itemId);
  if (!item || item.projectId !== project.id) notFound();

  const grant = { role: "client" as const, accessLinkId: accessLink.id, canViewAllItems: accessLink.canViewAllItems };
  if (!canAccessWorkItem(grant, item)) notFound();

  const [itemAttachments, comments, activityEvents] = await Promise.all([
    listAttachmentsByWorkItem(item.id),
    listCommentsByWorkItem(item.id),
    listActivityEvents(item.id),
  ]);
  const commentAttachments = await listAttachmentsByCommentIds(comments.map((comment) => comment.id));
  const attachmentsByComment = new Map<string, typeof commentAttachments>();
  for (const attachment of commentAttachments) {
    if (!attachment.commentId) continue;
    const existing = attachmentsByComment.get(attachment.commentId) ?? [];
    existing.push(attachment);
    attachmentsByComment.set(attachment.commentId, existing);
  }

  return (
    <IdentityGate>
      <div className="mx-auto max-w-2xl space-y-6 p-8 text-base">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          <WelcomeLine />
          <p className="text-muted-foreground">
            {item.shortRef} · {WORK_ITEM_TYPE_LABELS[item.type]} · {CLIENT_IMPACT_LABELS[item.clientImpact]} ·{" "}
            <span className="font-medium text-foreground">{WORK_ITEM_STATUS_LABELS[item.status]}</span>
          </p>
        </div>

        {item.status === "needs_info" && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            We need more information from you on this one — see the comments below.
          </div>
        )}

        {item.description && <p className="whitespace-pre-wrap">{item.description}</p>}

        {itemAttachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {itemAttachments.map((attachment) => (
              <AttachmentView key={attachment.id} attachment={attachment} />
            ))}
          </div>
        )}

        <CommentThread
          projectId={project.id}
          workItemId={item.id}
          comments={comments.map((comment) => ({
            ...comment,
            attachments: attachmentsByComment.get(comment.id) ?? [],
          }))}
          activityEvents={activityEvents}
        />
      </div>
    </IdentityGate>
  );
}
