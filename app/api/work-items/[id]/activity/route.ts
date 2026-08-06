import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { listActivityEvents } from "@/lib/workItems/activity";

// Owner-only: the item detail side panel (P5.3) is an owner-board feature.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const events = await listActivityEvents(id);
  return NextResponse.json({ events });
}
