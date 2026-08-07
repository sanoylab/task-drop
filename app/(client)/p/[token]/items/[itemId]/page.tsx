import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircleQuestion } from "lucide-react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { CommentThread } from "@/components/client/comment-thread";
import { IdentityGate } from "@/components/client/identity-gate";
import { WelcomeLine } from "@/components/client/welcome-line";
import { Card } from "@/components/ui/card";
import { ImpactBadge, StatusBadge, TypeBadge } from "@/components/ui/status-badge";
import { resolveClientEntry } from "@/lib/accessLinks/entry";
import { canAccessWorkItem } from "@/lib/auth/access";
import { listCommentsByWorkItem } from "@/lib/comments/service";
import { listAttachmentsByCommentIds, listAttachmentsByWorkItem } from "@/lib/uploads/service";
import { listActivityEvents } from "@/lib/workItems/activity";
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
      <div className="mx-auto max-w-2xl space-y-6 p-6 py-10 text-base sm:p-8">
        <div className="space-y-3">
          <Link
            href={`/p/${token}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            All requests
          </Link>
          <h1 className="title-face text-3xl text-balance">{item.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-muted-foreground">{item.shortRef}</span>
            <StatusBadge status={item.status} />
            <TypeBadge type={item.type} />
            <ImpactBadge impact={item.clientImpact} />
          </div>
          <p className="text-sm text-muted-foreground">
            <WelcomeLine />
          </p>
        </div>

        {item.status === "needs_info" && (
          <div className="flex items-start gap-3 rounded-xl border border-status-info/30 bg-status-info/[0.08] p-4">
            <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-status-info" />
            <div>
              <p className="font-medium text-status-info">We need a bit more from you</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Have a look at the comments below and reply when you get a chance.
              </p>
            </div>
          </div>
        )}

        {item.description && (
          <Card className="p-5">
            <p className="leading-relaxed whitespace-pre-wrap">{item.description}</p>
          </Card>
        )}

        {itemAttachments.length > 0 && <AttachmentGallery attachments={itemAttachments} />}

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
