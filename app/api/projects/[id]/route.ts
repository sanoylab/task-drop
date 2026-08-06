import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { updateProjectInputSchema } from "@/lib/projects/schemas";
import { updateProject } from "@/lib/projects/service";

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
