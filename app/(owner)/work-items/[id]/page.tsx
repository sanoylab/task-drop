import { notFound } from "next/navigation";
import { listActivityEvents } from "@/lib/workItems/activity";
import { getWorkItem } from "@/lib/workItems/service";
import { ActivityTimeline } from "./activity-timeline";

export default async function WorkItemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const workItem = await getWorkItem(id);
  if (!workItem) notFound();

  const events = await listActivityEvents(id);

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-8">
      <div>
        <p className="text-muted-foreground text-sm">{workItem.shortRef}</p>
        <h1 className="text-xl font-semibold tracking-tight">{workItem.title}</h1>
        <p className="text-muted-foreground text-sm">Status: {workItem.status}</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-sm font-medium">Activity</h2>
        <ActivityTimeline events={events} />
      </div>
    </div>
  );
}
