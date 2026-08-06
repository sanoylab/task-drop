import { z } from "zod";
import { MAX_VOICE_MEMO_SECONDS } from "./limits";

export const presignUploadInputSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive(),
});

export type PresignUploadInput = z.infer<typeof presignUploadInputSchema>;

// width/height (images) and durationSeconds (audio) are measured
// client-side once the file is actually decoded and only apply to their
// respective kinds — all optional here, service.ts only sets what's given.
export const completeUploadInputSchema = z.object({
  id: z.uuid(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationSeconds: z.number().int().positive().max(MAX_VOICE_MEMO_SECONDS).optional(),
});

export type CompleteUploadInput = z.infer<typeof completeUploadInputSchema>;
