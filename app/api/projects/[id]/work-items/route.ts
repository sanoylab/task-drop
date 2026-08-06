import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { createWorkItemInputSchema } from "@/lib/workItems/schemas";
import { createWorkItem, listWorkItemsByProject } from "@/lib/workItems/service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id: projectId } = await params;
  const items = await listWorkItemsByProject(projectId);
  return NextResponse.json({ workItems: items });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id: projectId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = createWorkItemInputSchema.safeParse({ ...body, projectId });
  if (!parsed.success) {
    return apiError(400, "Invalid work item details.");
  }

  const workItem = await createWorkItem(parsed.data);
  return NextResponse.json({ workItem }, { status: 201 });
}
