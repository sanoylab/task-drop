import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { canAccessWorkItem, requireProjectAccess } from "@/lib/auth/access";
import { listActivityEvents } from "@/lib/workItems/activity";
import { getWorkItem } from "@/lib/workItems/service";

// Was owner-only when the side panel was an owner-board feature. The client's
// request detail panel shows the same timeline, so this is now dual-role with
// the per-item check the comments route already uses: a canViewAllItems=false
// client must not read activity for an item submitted through another link.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workItem = await getWorkItem(id);
  if (!workItem) return apiError(404, "Not found.");

  const access = await requireProjectAccess(workItem.projectId);
  if (!access || !canAccessWorkItem(access, workItem)) return apiError(404, "Not found.");

  const events = await listActivityEvents(id);
  return NextResponse.json({ events });
}
