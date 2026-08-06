import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { createProjectInputSchema } from "@/lib/projects/schemas";
import { createProject, listProjects } from "@/lib/projects/service";

export async function GET() {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const projects = await listProjects();
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const body = await request.json().catch(() => null);
  const parsed = createProjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid project details.");
  }

  const project = await createProject(parsed.data);
  return NextResponse.json({ project }, { status: 201 });
}
