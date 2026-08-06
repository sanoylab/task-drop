import { getEmailSender } from "./index";
import { WORK_ITEM_STATUS_LABELS } from "@/lib/workItems/labels";

// SPEC.md: "optional client email on status change to ready_to_test and
// done" — "optional" because it only fires when the item actually has a
// submittedByEmail on file (an owner-created item, or an older item from
// before this existed, simply has nothing to send to). Never fires for any
// other status: SPEC.md's whole framing is "keep the client informed
// without email threads," a single "it's ready" ping, not a running
// notification for every status hop.
const NOTIFIABLE_STATUSES = new Set(["ready_to_test", "done"]);

export type StatusChangeEmailInput = {
  submittedByEmail: string | null;
  shortRef: string;
  title: string;
  status: string;
};

export async function maybeSendStatusChangeEmail(workItem: StatusChangeEmailInput): Promise<void> {
  if (!workItem.submittedByEmail) return;
  if (!NOTIFIABLE_STATUSES.has(workItem.status)) return;

  const label = WORK_ITEM_STATUS_LABELS[workItem.status as keyof typeof WORK_ITEM_STATUS_LABELS];
  const sender = getEmailSender();
  await sender.send({
    to: workItem.submittedByEmail,
    subject: `${workItem.shortRef}: ${label}`,
    body: `Your report "${workItem.title}" (${workItem.shortRef}) is now ${label.toLowerCase()}.`,
  });
}
