import type { Notifier } from "./notifier";

// Default — no NTFY_TOPIC configured, so the app runs with no external
// service and no API key, per SPEC.md's "no-op default" requirement.
export class NoopNotifier implements Notifier {
  async send(): Promise<void> {}
}
