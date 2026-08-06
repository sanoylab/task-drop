import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { updateWorkItemInputSchema } from "@/lib/workItems/schemas";
import { getWorkItem, updateWorkItem } from "@/lib/workItems/service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const workItem = await getWorkItem(id);
  if (!workItem) return apiError(404, "Work item not found.");

  return NextResponse.json({ workItem });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = updateWorkItemInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid work item details.");
  }

  const workItem = await updateWorkItem(id, parsed.data);
  if (!workItem) return apiError(404, "Work item not found.");

  return NextResponse.json({ workItem });
}
