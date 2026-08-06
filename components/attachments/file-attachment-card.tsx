import { Archive, File, FileSpreadsheet, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/lib/uploads/format";
import { getFileIconKind, type FileIconKind } from "@/lib/uploads/file-icon";

const ICONS: Record<FileIconKind, typeof File> = {
  pdf: FileText,
  text: FileText,
  spreadsheet: FileSpreadsheet,
  archive: Archive,
  generic: File,
};

type FileAttachmentCardProps = {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  downloadHref: string;
  className?: string;
};

// SPEC.md's generic file attachment path: "Show file type icon, size, and a
// download link." downloadHref points at /api/attachments/{id}/download
// (P3.4), which 307-redirects to a fresh presigned GET per request.
export function FileAttachmentCard({ fileName, contentType, sizeBytes, downloadHref, className }: FileAttachmentCardProps) {
  const Icon = ICONS[getFileIconKind(contentType)];
  return (
    <a
      href={downloadHref}
      className={cn(
        "flex items-center gap-3 rounded-lg border border-border p-2 text-sm hover:bg-muted",
        className,
      )}
    >
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{fileName}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(sizeBytes)}</span>
    </a>
  );
}
