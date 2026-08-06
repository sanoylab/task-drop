import { NoopNotifier } from "./noop";
import { NtfyNotifier } from "./ntfy";

export type { Notifier } from "./notifier";

// Same convention as lib/transcribe's provider selection: presence of the
// one documented env var (NTFY_TOPIC) picks the real implementation,
// nothing configured falls back to the no-op default.
export function getNotifier() {
  const topic = process.env.NTFY_TOPIC;
  if (topic) return new NtfyNotifier(topic);
  return new NoopNotifier();
}
