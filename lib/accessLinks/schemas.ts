import { z } from "zod";

export const createAccessLinkInputSchema = z.object({
  projectId: z.uuid(),
  label: z.string().trim().max(200).optional(),
  canViewAllItems: z.boolean().optional(),
  expiresAt: z.coerce.date().optional(),
});

export type CreateAccessLinkInput = z.infer<typeof createAccessLinkInputSchema>;
