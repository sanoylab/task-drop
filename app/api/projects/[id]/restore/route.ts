import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { restoreProject } from "@/lib/projects/service";

// Backs the ten-second undo window after a delete. Deliberately a separate
// route rather than a flag on PATCH: PATCH only ever matches rows that are not
// deleted, so it can't reach a deleted project by design.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const project = await restoreProject(id);
  if (!project) return apiError(404, "Project not found.");

  return NextResponse.json({ project });
}
