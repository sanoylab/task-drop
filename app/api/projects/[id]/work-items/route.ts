import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireProjectAccess } from "@/lib/auth/access";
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

// SPEC.md's client submit form (P4.5) posts here too — gated by
// requireProjectAccess rather than getOwnerSession, same dual-role pattern
// as the uploads routes (P3.2). `priority` is "owner only — never shown to
// or set by the client" (workItems.ts schema comment) and `accessLinkId`
// must reflect the caller's own link, not whatever a crafted request
// claims, so both are forced server-side for the client role rather than
// trusted from the body.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = await params;
  const access = await requireProjectAccess(projectId);
  if (!access) return apiError(404, "Not found.");

  const body = await request.json().catch(() => null);
  const parsed = createWorkItemInputSchema.safeParse({ ...body, projectId });
  if (!parsed.success) {
    return apiError(400, "Invalid work item details.");
  }

  const input =
    access.role === "client"
      ? { ...parsed.data, accessLinkId: access.accessLinkId, priority: undefined }
      : parsed.data;

  const workItem = await createWorkItem(input);
  return NextResponse.json({ workItem }, { status: 201 });
}
