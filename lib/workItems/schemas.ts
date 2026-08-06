import { z } from "zod";
import {
  clientImpactEnum,
  workItemPriorityEnum,
  workItemStatusEnum,
  workItemTypeEnum,
} from "@/db/schema";

export const workItemTypeSchema = z.enum(workItemTypeEnum.enumValues);
export const workItemStatusSchema = z.enum(workItemStatusEnum.enumValues);
export const workItemPrioritySchema = z.enum(workItemPriorityEnum.enumValues);
export const clientImpactSchema = z.enum(clientImpactEnum.enumValues);

export const createWorkItemInputSchema = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(20000).optional(),
  type: workItemTypeSchema,
  // The submitter sets this; owner-only priority defaults separately.
  clientImpact: clientImpactSchema.optional(),
  priority: workItemPrioritySchema.optional(),
  submittedByName: z.string().trim().max(200).optional(),
  submittedByEmail: z.email().optional(),
  accessLinkId: z.uuid().optional(),
  environment: z.record(z.string(), z.unknown()).optional(),
  // Attachments are uploaded before the work item exists (P3.2's pre-
  // submission upload flow — a client pastes a screenshot while still
  // filling out this form). Linked to the new row inside the same
  // transaction; see createWorkItem.
  attachmentIds: z.array(z.uuid()).max(20).optional(),
});

export type CreateWorkItemInput = z.infer<typeof createWorkItemInputSchema>;

// Direct field edits only — status changes go through the dedicated
// transition function (P2.7), which also writes the activityEvents row.
// Never let a plain update silently change status.
export const updateWorkItemInputSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(20000).nullable().optional(),
  type: workItemTypeSchema.optional(),
  clientImpact: clientImpactSchema.optional(),
  priority: workItemPrioritySchema.optional(),
});

export type UpdateWorkItemInput = z.infer<typeof updateWorkItemInputSchema>;

// SPEC.md's owner board filters: "project, type, status, impact, submitter,
// has attachments, and free text search across title, description,
// comments, and transcripts." `search` here is a plain title/description
// ILIKE for P5.1 — P5.6 upgrades it to the work_item_search tsvector table
// so it also covers comments/transcripts, per PLAN.md's split.
export const boardFilterSchema = z.object({
  projectId: z.uuid().optional(),
  type: workItemTypeSchema.optional(),
  status: workItemStatusSchema.optional(),
  clientImpact: clientImpactSchema.optional(),
  submitter: z.string().trim().min(1).max(200).optional(),
  hasAttachments: z.coerce.boolean().optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

export type BoardFilter = z.infer<typeof boardFilterSchema>;
