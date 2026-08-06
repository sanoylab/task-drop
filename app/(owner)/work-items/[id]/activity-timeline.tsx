import { describeActivityEvent } from "@/lib/workItems/activity";

type ActivityEvent = {
  id: string;
  type: string;
  actor: string;
  fromValue: string | null;
  toValue: string | null;
  createdAt: Date;
};

export function ActivityTimeline({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return <p className="text-muted-foreground text-sm">No activity yet.</p>;
  }

  return (
    <ol className="space-y-3">
      {events.map((event) => (
        <li key={event.id} className="border-border border-l-2 pl-3 text-sm">
          <p>{describeActivityEvent(event)}</p>
          <p className="text-muted-foreground text-xs">{event.createdAt.toLocaleString()}</p>
        </li>
      ))}
    </ol>
  );
}
