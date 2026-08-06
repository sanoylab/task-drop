// SPEC.md: "a Notifier interface with an ntfy implementation and a no-op
// default, fired on new item and new client comment, coalescing several
// events inside a few minutes into one message." One message per send —
// coalescing multiple queued events into that one message is
// lib/notify/service.ts's job, not the Notifier's.
export interface Notifier {
  send(message: string): Promise<void>;
}
