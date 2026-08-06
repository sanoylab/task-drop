import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { revokeAccessLink } from "@/lib/accessLinks/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const { id } = await params;
  const accessLink = await revokeAccessLink(id);
  if (!accessLink) return apiError(404, "Access link not found.");

  return NextResponse.json({ accessLink });
}
