import { z } from "zod";

export const createCommentInputSchema = z.object({
  workItemId: z.uuid(),
  body: z.string().trim().min(1).max(10000),
  // Only honored for the client role — the owner's author name is always
  // forced to "Owner" server-side (there's no display-name field to trust
  // from the request either way). See app/api/work-items/[id]/comments's
  // route for the enforcement.
  authorName: z.string().trim().min(1).max(200).optional(),
  // Same pre-upload-then-link pattern as work items (P4.5) — a client
  // pastes a screenshot into the comment box before the comment itself
  // exists.
  attachmentIds: z.array(z.uuid()).max(20).optional(),
});

export type CreateCommentInput = z.infer<typeof createCommentInputSchema>;
