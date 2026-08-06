import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { createAccessLinkInputSchema } from "@/lib/accessLinks/schemas";
import { createAccessLink, listAccessLinks } from "@/lib/accessLinks/service";

// Owner-only, like the projects routes it hangs off — clients never manage
// their own access links, so this is gated by getOwnerSession() directly,
// not requireProjectAccess().
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const accessLinks = await listAccessLinks(id);
  return NextResponse.json({ accessLinks });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = createAccessLinkInputSchema.safeParse({ ...body, projectId: id });
  if (!parsed.success) {
    return apiError(400, "Invalid access link details.");
  }

  const { accessLink, token } = await createAccessLink(parsed.data);
  // token is returned only here, this once — it's never persisted or
  // retrievable again after this response.
  return NextResponse.json({ accessLink, token }, { status: 201 });
}
