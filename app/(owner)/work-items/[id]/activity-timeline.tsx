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
    <ol className="relative space-y-5 before:absolute before:top-1.5 before:bottom-1.5 before:left-[3px] before:w-px before:bg-border">
      {events.map((event) => (
        <li key={event.id} className="relative pl-5 text-sm">
          <span
            aria-hidden
            className="absolute top-1.5 left-0 size-[7px] rounded-full bg-muted-foreground/40 ring-4 ring-card"
          />
          <p className="leading-snug">{describeActivityEvent(event)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{event.createdAt.toLocaleString()}</p>
        </li>
      ))}
    </ol>
  );
}
