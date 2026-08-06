import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { updateProjectInputSchema } from "@/lib/projects/schemas";
import { deleteProject, getProject, getProjectDeletionImpact, updateProject } from "@/lib/projects/service";

// Backs the delete confirmation dialog: the owner is told what breaks before
// they are asked to type the project name.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const project = await getProject(id);
  if (!project) return apiError(404, "Project not found.");

  const impact = await getProjectDeletionImpact(id);
  return NextResponse.json({ project, impact });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = updateProjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid project details.");
  }

  const project = await updateProject(id, parsed.data);
  if (!project) return apiError(404, "Project not found.");

  return NextResponse.json({ project });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const project = await deleteProject(id);
  if (!project) return apiError(404, "Project not found.");

  return NextResponse.json({ project });
}
