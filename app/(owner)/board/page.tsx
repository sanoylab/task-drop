import { BoardView } from "@/components/board/board-view";
import { listProjects } from "@/lib/projects/service";

export default async function BoardPage() {
  const projects = await listProjects();

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <h1 className="text-xl font-semibold tracking-tight">Board</h1>
      <BoardView projects={projects.map((project) => ({ id: project.id, name: project.name, code: project.code }))} />
    </div>
  );
}
