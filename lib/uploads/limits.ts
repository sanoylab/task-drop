import type { attachmentKindEnum } from "@/db/schema";

// SPEC.md's "File attachments" section: "Any file up to 25 MB, size
// enforced when issuing the presigned URL." One cap for every kind — SPEC.md
// gives no separate number for images or audio.
export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024;

type AttachmentKind = (typeof attachmentKindEnum.enumValues)[number];

export function classifyAttachmentKind(contentType: string): AttachmentKind {
  if (contentType.startsWith("image/")) return "image";
  if (contentType.startsWith("audio/")) return "audio";
  return "file";
}

// Content types rejected outright regardless of size — SPEC.md's "reject
// executable content types". Not exhaustive antivirus, just refusing to
// knowingly host and re-serve runnable code from client-submitted uploads.
const EXECUTABLE_CONTENT_TYPES = new Set([
  "application/x-msdownload",
  "application/x-msdos-program",
  "application/x-executable",
  "application/x-elf",
  "application/x-mach-binary",
  "application/vnd.microsoft.portable-executable",
  "application/x-sh",
  "application/x-shellscript",
  "application/x-bat",
  "application/x-msi",
  "application/vnd.apple.installer+xml",
  "application/java-archive",
  "application/vnd.android.package-archive",
  "application/x-dosexec",
]);

export function isExecutableContentType(contentType: string): boolean {
  return EXECUTABLE_CONTENT_TYPES.has(contentType.toLowerCase());
}
