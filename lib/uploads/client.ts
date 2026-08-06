// Browser-side counterpart to lib/uploads/service.ts's two-phase upload
// flow. Pure orchestration functions (no React) so the upload state machine
// is Vitest-covered directly; components/attachments/paste-capture-zone.tsx
// is the thin UI layer on top, verified manually in a browser instead (see
// docs/decisions.md — no jsdom/RTL in this repo yet).
import { classifyAttachmentKind, isExecutableContentType, MAX_ATTACHMENT_SIZE_BYTES, MAX_UPLOAD_MB } from "./limits";

export { MAX_ATTACHMENT_SIZE_BYTES };

export class UploadError extends Error {}

export type AttachmentRecord = {
  id: string;
  projectId: string;
  workItemId: string | null;
  commentId: string | null;
  kind: "image" | "audio" | "file";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  transcriptText: string | null;
  transcriptStatus: string;
  uploadStatus: string;
  createdAt: string;
  deletedAt: string | null;
};

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return fallback;
}

async function presignUpload(input: {
  projectId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ attachment: AttachmentRecord; uploadUrl: string }> {
  const response = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new UploadError(await readErrorMessage(response, "Could not start the upload."));
  }
  return response.json();
}

async function completeUpload(input: {
  id: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
}): Promise<{ attachment: AttachmentRecord }> {
  const response = await fetch("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new UploadError(await readErrorMessage(response, "Could not finish the upload."));
  }
  return response.json();
}

// SPEC.md: "After the upload completes, the client calls a
// POST /api/attachments/{id}/transcribe route." The route awaits the whole
// thing inline (see docs/decisions.md), so the response already carries the
// final transcriptStatus/transcriptText — no polling needed.
export async function transcribeAttachment(attachmentId: string): Promise<AttachmentRecord> {
  const response = await fetch(`/api/attachments/${attachmentId}/transcribe`, { method: "POST" });
  if (!response.ok) {
    throw new UploadError(await readErrorMessage(response, "Could not transcribe the recording."));
  }
  const { attachment } = await response.json();
  return attachment;
}

export type XHRFactory = () => XMLHttpRequest;

// Progress during the PUT is only observable via XHR's `upload.progress`
// event — fetch has no equivalent, and SPEC.md requires an actual progress
// ring, not an indeterminate spinner.
export function putFileWithProgress(
  url: string,
  file: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
  xhrFactory: XHRFactory = () => new XMLHttpRequest(),
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = xhrFactory();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(new UploadError(`Upload failed (${xhr.status}).`));
      }
    });
    xhr.addEventListener("error", () => reject(new UploadError("Upload failed.")));
    xhr.send(file);
  });
}

export type ImageDimensions = { width: number; height: number };
export type ImageMeasurer = (file: Blob) => Promise<ImageDimensions | undefined>;

// `createImageBitmap` isn't available in Vitest's node environment, so this
// default implementation is exercised manually in a browser; tests inject a
// stub `measureImage` to cover the orchestration around it instead.
export const measureImageDimensions: ImageMeasurer = async (file) => {
  if (typeof createImageBitmap !== "function") return undefined;
  try {
    const bitmap = await createImageBitmap(file);
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dimensions;
  } catch {
    return undefined;
  }
};

export async function uploadAttachment(options: {
  projectId: string;
  file: File;
  // Voice memos (components/attachments/voice-recorder.tsx) know their exact
  // duration from the recording timer itself, so they pass it directly
  // rather than going through measureImage's post-hoc decode path.
  durationSeconds?: number;
  onProgress?: (fraction: number) => void;
  xhrFactory?: XHRFactory;
  measureImage?: ImageMeasurer;
}): Promise<AttachmentRecord> {
  const { projectId, file, durationSeconds, onProgress, xhrFactory, measureImage = measureImageDimensions } = options;

  // Client-side pre-checks are UX only (fail fast, no wasted round trip) —
  // /api/uploads/presign enforces the same limits server-side regardless.
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new UploadError(`File is too large (${MAX_UPLOAD_MB} MB max).`);
  }
  if (isExecutableContentType(file.type)) {
    throw new UploadError("This file type isn't allowed.");
  }

  const contentType = file.type || "application/octet-stream";
  const { attachment, uploadUrl } = await presignUpload({
    projectId,
    fileName: file.name || "pasted-image.png",
    contentType,
    sizeBytes: file.size,
  });

  await putFileWithProgress(uploadUrl, file, contentType, onProgress ?? (() => {}), xhrFactory);

  const dimensions = classifyAttachmentKind(contentType) === "image" ? await measureImage(file) : undefined;

  const { attachment: completed } = await completeUpload({
    id: attachment.id,
    ...dimensions,
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
  });
  return completed;
}
