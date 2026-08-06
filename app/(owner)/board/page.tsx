import Link from "next/link";
import { BoardView } from "@/components/board/board-view";
import { ThemeToggle } from "@/components/theme-toggle";
import { listProjects } from "@/lib/projects/service";

export default async function BoardPage() {
  const projects = await listProjects();

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Board</h1>
        <div className="flex items-center gap-3">
          <Link href="/projects" className="text-primary text-sm underline underline-offset-2">
            Projects
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <BoardView projects={projects.map((project) => ({ id: project.id, name: project.name, code: project.code }))} />
    </div>
  );
}
