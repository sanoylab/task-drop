import { jwtVerify, SignJWT } from "jose";

export const OWNER_SESSION_COOKIE = "td_owner_session";
const ALG = "HS256";
const SESSION_TTL = "7d";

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
