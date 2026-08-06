import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { markAccessLinkUsed, resolveAccessLinkByToken } from "@/lib/accessLinks/service";
import { CLIENT_SESSION_COOKIE, CLIENT_SESSION_COOKIE_OPTIONS, issueClientSessionToken } from "@/lib/auth/session";

// A Server Component can't set cookies, so the /p/{token} page (which stays
// the stable, bookmarkable URL — CLAUDE.md's directory layout puts client
// pages at /p/[token]) redirects here once per browser to actually issue the
// cookie, then bounces straight back. Revisiting /p/{token} after that finds
// a matching cookie already in place and never redirects through here again
// — see docs/decisions.md.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const accessLink = await resolveAccessLinkByToken(token);
  if (!accessLink) return apiError(404, "Not found.");

  await markAccessLinkUsed(accessLink.id);
  const sessionToken = await issueClientSessionToken(accessLink.id);

  const response = NextResponse.redirect(new URL(`/p/${token}`, request.url));
  response.cookies.set(CLIENT_SESSION_COOKIE, sessionToken, CLIENT_SESSION_COOKIE_OPTIONS);
  return response;
}
