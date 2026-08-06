import type { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";

type WorkItemStatus = (typeof workItemStatusEnum.enumValues)[number];
type WorkItemType = (typeof workItemTypeEnum.enumValues)[number];
type ClientImpact = (typeof clientImpactEnum.enumValues)[number];

// SPEC.md: "needs_info makes the item visually stand out in the client's
// list, so it is obvious the ball is in their court" — the label itself
// carries that framing ("Needs your input") rather than the raw enum value.
export const WORK_ITEM_STATUS_LABELS: Record<WorkItemStatus, string> = {
  new: "New",
  in_progress: "In progress",
  needs_info: "Needs your input",
  ready_to_test: "Ready to test",
  done: "Done",
  declined: "Declined",
};

export const WORK_ITEM_TYPE_LABELS: Record<WorkItemType, string> = {
  bug: "Bug",
  feature: "Feature",
  question: "Question",
  change: "Change",
};

export const CLIENT_IMPACT_LABELS: Record<ClientImpact, string> = {
  blocking: "Blocking",
  annoying: "Annoying",
  nice_to_have: "Nice to have",
};
