import { Bug, CircleHelp, PenLine, Sparkles } from "lucide-react";
import type { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CLIENT_IMPACT_LABELS,
  WORK_ITEM_STATUS_LABELS,
  WORK_ITEM_TYPE_LABELS,
} from "@/lib/workItems/labels";

type Status = (typeof workItemStatusEnum.enumValues)[number];
type WorkType = (typeof workItemTypeEnum.enumValues)[number];
type Impact = (typeof clientImpactEnum.enumValues)[number];

// Full class strings, never interpolated — Tailwind only emits what it can see
// literally in the source. Colours come from the --status-* tokens in
// globals.css so light and dark stay in step.
const STATUS_STYLES: Record<Status, { text: string; soft: string; bar: string; dot: string }> = {
  new: {
    text: "text-status-new",
    soft: "bg-status-new/10 text-status-new border-status-new/20",
    bar: "bg-status-new",
    dot: "bg-status-new",
  },
  in_progress: {
    text: "text-status-progress",
    soft: "bg-status-progress/10 text-status-progress border-status-progress/20",
    bar: "bg-status-progress",
    dot: "bg-status-progress",
  },
  needs_info: {
    text: "text-status-info",
    soft: "bg-status-info/12 text-status-info border-status-info/25",
    bar: "bg-status-info",
    dot: "bg-status-info",
  },
  ready_to_test: {
    text: "text-status-test",
    soft: "bg-status-test/10 text-status-test border-status-test/20",
    bar: "bg-status-test",
    dot: "bg-status-test",
  },
  done: {
    text: "text-status-done",
    soft: "bg-status-done/10 text-status-done border-status-done/20",
    bar: "bg-status-done",
    dot: "bg-status-done",
  },
  declined: {
    text: "text-status-declined",
    soft: "bg-status-declined/10 text-status-declined border-status-declined/20",
    bar: "bg-status-declined",
    dot: "bg-status-declined",
  },
};

export function statusStyle(status: Status) {
  return STATUS_STYLES[status] ?? STATUS_STYLES.new;
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-1.5 shrink-0 rounded-full", statusStyle(status).dot, className)}
    />
  );
}

export function StatusBadge({
  status,
  className,
  size,
}: {
  status: Status;
  className?: string;
  size?: "default" | "sm";
}) {
  return (
    <Badge variant="outline" size={size} className={cn(statusStyle(status).soft, className)}>
      <StatusDot status={status} />
      {WORK_ITEM_STATUS_LABELS[status]}
    </Badge>
  );
}

const TYPE_ICONS: Record<WorkType, typeof Bug> = {
  bug: Bug,
  feature: Sparkles,
  question: CircleHelp,
  change: PenLine,
};

export function TypeBadge({
  type,
  className,
  size,
}: {
  type: WorkType;
  className?: string;
  size?: "default" | "sm";
}) {
  const Icon = TYPE_ICONS[type] ?? PenLine;
  return (
    <Badge variant="neutral" size={size} className={className}>
      <Icon />
      {WORK_ITEM_TYPE_LABELS[type]}
    </Badge>
  );
}

const IMPACT_STYLES: Record<Impact, string> = {
  blocking: "bg-destructive/10 text-destructive border-destructive/20",
  annoying: "bg-status-info/12 text-status-info border-status-info/25",
  nice_to_have: "bg-muted text-muted-foreground border-border",
};

export function ImpactBadge({
  impact,
  className,
  size,
}: {
  impact: Impact;
  className?: string;
  size?: "default" | "sm";
}) {
  return (
    <Badge variant="outline" size={size} className={cn(IMPACT_STYLES[impact], className)}>
      {CLIENT_IMPACT_LABELS[impact]}
    </Badge>
  );
}
