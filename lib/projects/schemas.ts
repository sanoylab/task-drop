import { z } from "zod";

export const createProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  clientName: z.string().trim().max(200).optional(),
  color: z.string().trim().max(20).optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectInputSchema>;

export const updateProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  clientName: z.string().trim().max(200).nullable().optional(),
  color: z.string().trim().max(20).nullable().optional(),
  // Owner UI toggles this instead of a separate archive endpoint.
  archived: z.boolean().optional(),
});

export type UpdateProjectInput = z.infer<typeof updateProjectInputSchema>;
