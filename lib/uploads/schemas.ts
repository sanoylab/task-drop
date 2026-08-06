import { z } from "zod";

export const presignUploadInputSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive(),
});

export type PresignUploadInput = z.infer<typeof presignUploadInputSchema>;
