import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { loginInputSchema, verifyOwnerCredentials } from "@/lib/auth/credentials";
import {
  issueOwnerSessionToken,
  OWNER_SESSION_COOKIE,
  OWNER_SESSION_COOKIE_OPTIONS,
  OWNER_SESSION_TTL_SECONDS,
} from "@/lib/auth/session";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid email or password.");
  }

  const valid = await verifyOwnerCredentials(parsed.data.email, parsed.data.password);
  if (!valid) {
    return apiError(401, "Invalid email or password.");
  }

  const token = await issueOwnerSessionToken(parsed.data.email);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(OWNER_SESSION_COOKIE, token, {
    ...OWNER_SESSION_COOKIE_OPTIONS,
    maxAge: OWNER_SESSION_TTL_SECONDS,
  });
  return response;
}
