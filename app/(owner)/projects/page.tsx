import { FolderOpen } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { listProjects } from "@/lib/projects/service";
import { CreateProjectForm } from "./create-project-form";
import { ProjectCard } from "./project-card";

export default async function ProjectsPage() {
  const projects = await listProjects();

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 lg:p-8">
      <PageHeader
        title="Projects"
        description="A project groups one client's requests and owns their share links."
      />

      <CreateProjectForm />

      {projects.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 border-dashed p-12 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
            <FolderOpen className="size-5" />
          </span>
          <p className="font-medium">No projects yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Create your first project above, then share its link with a client so they can start
            sending requests.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={{
                id: project.id,
                name: project.name,
                code: project.code,
                description: project.description,
                archivedAt: project.archivedAt,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
