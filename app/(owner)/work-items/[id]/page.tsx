import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ImpactBadge, StatusBadge, TypeBadge } from "@/components/ui/status-badge";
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
    <div className="mx-auto max-w-3xl space-y-6 p-6 lg:p-8">
      <div className="space-y-3">
        <Link
          href="/board"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Board
        </Link>
        <h1 className="title-face text-3xl text-balance">{workItem.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">{workItem.shortRef}</span>
          <StatusBadge status={workItem.status} />
          <TypeBadge type={workItem.type} />
          <ImpactBadge impact={workItem.clientImpact} />
        </div>
      </div>

      {workItem.description && (
        <Card className="p-5">
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{workItem.description}</p>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-4 text-sm font-medium text-muted-foreground">Activity</h2>
        <ActivityTimeline events={events} />
      </Card>
    </div>
  );
}
