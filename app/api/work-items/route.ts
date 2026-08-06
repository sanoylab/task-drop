import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { boardFilterSchema } from "@/lib/workItems/schemas";
import { listWorkItemsForBoard } from "@/lib/workItems/service";

// Owner-only: the board spans every project at once (SPEC.md: "project" is
// just one of the filter dimensions), unlike the client-facing pages which
// are always scoped to a single project's access link.
export async function GET(request: Request) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const url = new URL(request.url);
  const parsed = boardFilterSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "Invalid filters.");
  }

  const workItems = await listWorkItemsForBoard(parsed.data);
  return NextResponse.json({ workItems });
}
