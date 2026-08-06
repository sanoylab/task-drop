import { notFound } from "next/navigation";
import { listAccessLinks } from "@/lib/accessLinks/service";
import { getProject } from "@/lib/projects/service";
import { AccessLinksClient } from "./access-links-client";

export default async function AccessLinksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();

  const accessLinks = await listAccessLinks(id);

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{project.name} — access links</h1>
        <p className="text-sm text-muted-foreground">{project.code}</p>
      </div>
      <AccessLinksClient projectId={project.id} initialAccessLinks={accessLinks} />
    </div>
  );
}
