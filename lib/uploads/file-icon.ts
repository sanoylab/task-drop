export type FileIconKind = "pdf" | "text" | "spreadsheet" | "archive" | "generic";

const ARCHIVE_CONTENT_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/x-7z-compressed",
  "application/x-rar-compressed",
  "application/gzip",
  "application/x-tar",
]);

const SPREADSHEET_CONTENT_TYPES = new Set([
  "text/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

// SPEC.md's generic file attachment path needs "a type icon" — this maps a
// content type down to a small, stable set of icon buckets so the
// presentational component (components/attachments/file-attachment-card.tsx)
// doesn't need its own content-type knowledge.
export function getFileIconKind(contentType: string): FileIconKind {
  if (contentType === "application/pdf") return "pdf";
  if (SPREADSHEET_CONTENT_TYPES.has(contentType)) return "spreadsheet";
  if (ARCHIVE_CONTENT_TYPES.has(contentType)) return "archive";
  if (contentType.startsWith("text/")) return "text";
  return "generic";
}
