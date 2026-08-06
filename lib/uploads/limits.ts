import type { attachmentKindEnum } from "@/db/schema";

// SPEC.md asks for 25 MB, "enforced when issuing the presigned URL". That
// number assumed bytes went browser -> S3 directly, never touching the app.
// With STORAGE_DRIVER=postgres they travel through a Route Handler instead,
// and Vercel rejects any request body over 4.5 MB before our code runs — a
// 25 MB cap would just mean a confusing platform-level failure.
//
// So the default drops to 4 MB (comfortably inside that ceiling). Raise it via
// NEXT_PUBLIC_MAX_UPLOAD_MB when self-hosting or using STORAGE_DRIVER=s3,
// where the browser uploads straight to the bucket and no such limit applies.
// NEXT_PUBLIC_ because lib/uploads/client.ts pre-checks the same number in the
// browser; the server re-checks it regardless.
const DEFAULT_MAX_UPLOAD_MB = 4;

function maxUploadMegabytes(): number {
  const raw = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_UPLOAD_MB;
}

export const MAX_UPLOAD_MB = maxUploadMegabytes();
export const MAX_ATTACHMENT_SIZE_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

// SPEC.md's voice memo section: "Max 3 minutes enforced on both sides."
// Client side this stops the recording at the cap (components/attachments/
// voice-recorder.tsx); server side it's the ceiling on completeUploadInputSchema's
// durationSeconds so a tampered request can't record a longer duration.
export const MAX_VOICE_MEMO_SECONDS = 180;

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
