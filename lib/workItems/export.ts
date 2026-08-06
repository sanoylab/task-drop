import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachments } from "@/db/schema";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "./labels";
import { listWorkItemsForBoard } from "./service";
import type { BoardFilter } from "./schemas";

export type ExportRow = {
  shortRef: string;
  title: string;
  type: string;
  status: string;
  clientImpact: string;
  submittedByName: string | null;
  submittedByEmail: string | null;
  createdAt: Date;
  closedAt: Date | null;
  description: string | null;
  attachmentUrls: string[];
};

// SPEC.md: "CSV and markdown export of the current filtered view,
// attachments listed as links." Scoped to each item's own attachments (its
// original submission) rather than the whole comment thread's — this is an
// escape hatch back to the reported items themselves, not a full activity
// archive. Links point at the stable /api/attachments/{id}/download route
// (owner-authenticated, presigns fresh on click) rather than a raw S3 URL,
// so exporting never has to presign N attachments synchronously.
export async function buildExportRows(filters: BoardFilter, baseUrl: string): Promise<ExportRow[]> {
  const items = await listWorkItemsForBoard(filters);
  if (items.length === 0) return [];

  const itemIds = items.map((item) => item.id);
  const attachmentRows = await db
    .select({ id: attachments.id, workItemId: attachments.workItemId })
    .from(attachments)
    .where(
      and(
        inArray(attachments.workItemId, itemIds),
        // Comment attachments also carry workItemId (see lib/comments/service.ts) —
        // excluded here for the same reason lib/uploads/service.ts's
        // listWorkItemAttachments excludes them: this is the item's own
        // submission, not the whole thread.
        isNull(attachments.commentId),
        isNull(attachments.deletedAt),
        eq(attachments.uploadStatus, "complete"),
      ),
    );

  const attachmentsByItem = new Map<string, string[]>();
  for (const row of attachmentRows) {
    if (!row.workItemId) continue;
    const list = attachmentsByItem.get(row.workItemId) ?? [];
    list.push(`${baseUrl}/api/attachments/${row.id}/download`);
    attachmentsByItem.set(row.workItemId, list);
  }

  return items.map((item) => ({
    shortRef: item.shortRef,
    title: item.title,
    type: WORK_ITEM_TYPE_LABELS[item.type as keyof typeof WORK_ITEM_TYPE_LABELS],
    status: WORK_ITEM_STATUS_LABELS[item.status as keyof typeof WORK_ITEM_STATUS_LABELS],
    clientImpact: CLIENT_IMPACT_LABELS[item.clientImpact as keyof typeof CLIENT_IMPACT_LABELS],
    submittedByName: item.submittedByName,
    submittedByEmail: item.submittedByEmail,
    createdAt: item.createdAt,
    closedAt: item.closedAt,
    description: item.description,
    attachmentUrls: attachmentsByItem.get(item.id) ?? [],
  }));
}

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const CSV_HEADER = ["Ref", "Title", "Type", "Status", "Impact", "Submitted by", "Email", "Created", "Closed", "Description", "Attachments"];

export function toCsv(rows: ExportRow[]): string {
  const lines = [CSV_HEADER.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.shortRef,
        row.title,
        row.type,
        row.status,
        row.clientImpact,
        row.submittedByName ?? "",
        row.submittedByEmail ?? "",
        row.createdAt.toISOString(),
        row.closedAt?.toISOString() ?? "",
        row.description ?? "",
        row.attachmentUrls.join(" "),
      ]
        .map(csvField)
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}

export function toMarkdown(rows: ExportRow[]): string {
  if (rows.length === 0) return "No items match these filters.\n";

  return (
    rows
      .map((row) => {
        const lines = [
          `## ${row.shortRef}: ${row.title}`,
          "",
          `- Type: ${row.type}`,
          `- Status: ${row.status}`,
          `- Impact: ${row.clientImpact}`,
          `- Submitted by: ${row.submittedByName ?? "—"}${row.submittedByEmail ? ` (${row.submittedByEmail})` : ""}`,
          `- Created: ${row.createdAt.toISOString()}`,
          `- Closed: ${row.closedAt?.toISOString() ?? "—"}`,
        ];
        if (row.description) lines.push("", row.description);
        if (row.attachmentUrls.length > 0) {
          lines.push("", "Attachments:", ...row.attachmentUrls.map((url) => `- ${url}`));
        }
        return lines.join("\n");
      })
      .join("\n\n") + "\n"
  );
}
