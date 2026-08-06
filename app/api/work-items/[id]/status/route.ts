import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { workItemStatusSchema } from "@/lib/workItems/schemas";
import { InvalidTransitionError, transitionWorkItemStatus } from "@/lib/workItems/transitions";

const statusInputSchema = z.object({ status: workItemStatusSchema });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = statusInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid status.");
  }

  try {
    const workItem = await transitionWorkItemStatus(id, parsed.data.status, session.email);
    if (!workItem) return apiError(404, "Work item not found.");
    return NextResponse.json({ workItem });
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      return apiError(400, error.message);
    }
    throw error;
  }
}
