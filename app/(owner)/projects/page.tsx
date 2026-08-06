import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { listProjects } from "@/lib/projects/service";
import { CreateProjectForm } from "./create-project-form";

export default async function ProjectsPage() {
  const projects = await listProjects();

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
        <div className="flex items-center gap-3">
          <Link href="/board" className="text-primary text-sm underline underline-offset-2">
            Board
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <CreateProjectForm />
      {projects.length === 0 ? (
        <p className="text-muted-foreground text-sm">No projects yet. Create one above.</p>
      ) : (
        <ul className="divide-border rounded-lg border divide-y">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-medium">{project.name}</p>
                <p className="text-muted-foreground text-sm">
                  {project.code}
                  {project.archivedAt ? " · archived" : ""}
                </p>
              </div>
              <Link href={`/projects/${project.id}/access-links`} className="text-primary text-sm underline underline-offset-2">
                Access links
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
