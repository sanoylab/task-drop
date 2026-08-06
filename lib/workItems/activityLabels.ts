// Pure, no `lib/db/client` import — deliberately split out of activity.ts
// so client components (components/board/item-detail-panel.tsx) can import
// this formatting function without dragging `postgres` (a Node-only
// package, breaks the browser build) into the client bundle via
// activity.ts's listActivityEvents.
export type ActivityEventLike = {
  type: string;
  actor: string;
  fromValue: string | null;
  toValue: string | null;
};

// Interleaved with comments in a single timeline later (P6.1).
export function describeActivityEvent(event: ActivityEventLike): string {
  if (event.type === "status_change") {
    return `${event.actor} changed status from ${event.fromValue ?? "?"} to ${event.toValue ?? "?"}`;
  }
  if (event.type === "created") {
    return `${event.actor} created this item`;
  }
  return `${event.actor} — ${event.type}`;
}
