import type { Notifier } from "./notifier";

const NTFY_SERVER = "https://ntfy.sh";

// SPEC.md just names "an ntfy implementation" — .env.example only documents
// NTFY_TOPIC, so this targets the free public ntfy.sh server rather than
// adding a second env var for a self-hosted server URL nobody asked for
// yet. Add NTFY_SERVER later if that's ever needed.
export class NtfyNotifier implements Notifier {
  constructor(private readonly topic: string) {}

  async send(message: string): Promise<void> {
    const response = await fetch(`${NTFY_SERVER}/${this.topic}`, {
      method: "POST",
      body: message,
    });
    if (!response.ok) {
      throw new Error(`ntfy send failed: ${response.status}`);
    }
  }
}
