import { PageHeader } from "@/components/app-shell";
import { BoardView } from "@/components/board/board-view";
import { listProjects } from "@/lib/projects/service";

export default async function BoardPage() {
  const projects = await listProjects();

  return (
    <div className="space-y-6 p-6 lg:p-8">
      <PageHeader
        title="Board"
        description={
          projects.length === 0
            ? "No projects yet — create one to start collecting requests."
            : `Triage requests across ${projects.length} ${projects.length === 1 ? "project" : "projects"}.`
        }
      />
      <BoardView
        projects={projects.map((project) => ({ id: project.id, name: project.name, code: project.code }))}
      />
    </div>
  );
}
