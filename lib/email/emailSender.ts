// SPEC.md: "optional client email on status change to ready_to_test and
// done, behind an EmailSender interface with a console implementation by
// default and a Resend implementation available."
export interface EmailSender {
  send(input: { to: string; subject: string; body: string }): Promise<void>;
}
