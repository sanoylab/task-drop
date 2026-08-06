import { ConsoleEmailSender } from "./console";
import { ResendEmailSender } from "./resend";

export type { EmailSender } from "./emailSender";

// Same provider-selection convention as lib/notify/lib/transcribe: both
// RESEND_API_KEY and EMAIL_FROM must be set to use the real provider,
// otherwise the no-account-needed console default runs.
export function getEmailSender() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (apiKey && from) return new ResendEmailSender(apiKey, from);
  return new ConsoleEmailSender();
}
