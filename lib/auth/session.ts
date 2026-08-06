import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

export const OWNER_SESSION_COOKIE = "td_owner_session";
const ALG = "HS256";
const SESSION_TTL = "7d";
export const OWNER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export const OWNER_SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export type OwnerSession = { email: string };

export async function issueOwnerSessionToken(email: string): Promise<string> {
  return new SignJWT({ role: "owner", email })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(getSecretKey());
}

export async function verifyOwnerSessionToken(token: string): Promise<OwnerSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: [ALG] });
    if (payload.role !== "owner" || typeof payload.email !== "string") return null;
    return { email: payload.email };
  } catch {
    return null;
  }
}

// Single read point for the owner session cookie — Server Components/layouts
// and Route Handlers both call this rather than reading the cookie
// themselves. See CLAUDE.md's "enforce scoping in one place" convention.
export async function getOwnerSession(): Promise<OwnerSession | null> {
  const store = await cookies();
  const token = store.get(OWNER_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyOwnerSessionToken(token);
}
