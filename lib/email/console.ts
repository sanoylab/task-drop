import type { EmailSender } from "./emailSender";

// Default — no RESEND_API_KEY/EMAIL_FROM configured, so the app runs with
// no email provider account. Logs instead of sending, per SPEC.md's
// "console implementation by default."
export class ConsoleEmailSender implements EmailSender {
  async send(input: { to: string; subject: string; body: string }): Promise<void> {
    console.log(`[email] to=${input.to} subject="${input.subject}"\n${input.body}`);
  }
}
