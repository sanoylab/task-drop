import type { EmailSender } from "./emailSender";

// Plain fetch against Resend's REST API rather than the `resend` npm
// package — avoids a new dependency for one POST call, same reasoning as
// lib/notify/ntfy.ts using fetch directly instead of an ntfy SDK.
export class ResendEmailSender implements EmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(input: { to: string; subject: string; body: string }): Promise<void> {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: input.to,
        subject: input.subject,
        text: input.body,
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend send failed: ${response.status}`);
    }
  }
}
