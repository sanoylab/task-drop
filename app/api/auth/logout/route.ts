import { NextResponse } from "next/server";
import { OWNER_SESSION_COOKIE, OWNER_SESSION_COOKIE_OPTIONS } from "@/lib/auth/session";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(OWNER_SESSION_COOKIE, "", { ...OWNER_SESSION_COOKIE_OPTIONS, maxAge: 0 });
  return response;
}
