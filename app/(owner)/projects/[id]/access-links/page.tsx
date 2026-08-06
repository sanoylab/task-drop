import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { listAccessLinks } from "@/lib/accessLinks/service";
import { getProject } from "@/lib/projects/service";
import { AccessLinksClient } from "./access-links-client";

export default async function AccessLinksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();

  const accessLinks = await listAccessLinks(id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 lg:p-8">
      <div className="space-y-3">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Projects
        </Link>
        <PageHeader title="Access links" description={`Share links for ${project.name}.`}>
          <Badge variant="neutral" className="font-mono tracking-tight">
            {project.code}
          </Badge>
        </PageHeader>
      </div>
      <AccessLinksClient projectId={project.id} initialAccessLinks={accessLinks} />
    </div>
  );
}
