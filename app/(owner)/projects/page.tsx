import { listProjects } from "@/lib/projects/service";
import { CreateProjectForm } from "./create-project-form";

export default async function ProjectsPage() {
  const projects = await listProjects();

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-8">
      <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
      <CreateProjectForm />
      {projects.length === 0 ? (
        <p className="text-muted-foreground text-sm">No projects yet. Create one above.</p>
      ) : (
        <ul className="divide-border rounded-lg border divide-y">
          {projects.map((project) => (
            <li key={project.id} className="p-4">
              <p className="font-medium">{project.name}</p>
              <p className="text-muted-foreground text-sm">
                {project.code}
                {project.archivedAt ? " · archived" : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
