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

export const CLIENT_SESSION_COOKIE = "td_client_session";
// Long-lived on purpose — unlike the owner's JWT, this token carries no
// authority by itself beyond an opaque accessLinkId. requireProjectAccess
// re-checks revoked/expired against the DB on every call (P4.2's decisions
// log), so an old cookie for a since-revoked link stops working immediately
// regardless of its own TTL; there's no security reason to force clients to
// re-visit /p/{token} more often than this.
const CLIENT_SESSION_TTL = "30d";

export const CLIENT_SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export type ClientSession = { accessLinkId: string };

export async function issueClientSessionToken(accessLinkId: string): Promise<string> {
  return new SignJWT({ role: "client", accessLinkId })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(CLIENT_SESSION_TTL)
    .sign(getSecretKey());
}

export async function verifyClientSessionToken(token: string): Promise<ClientSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: [ALG] });
    if (payload.role !== "client" || typeof payload.accessLinkId !== "string") return null;
    return { accessLinkId: payload.accessLinkId };
  } catch {
    return null;
  }
}

export async function getClientSession(): Promise<ClientSession | null> {
  const store = await cookies();
  const token = store.get(CLIENT_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyClientSessionToken(token);
}
