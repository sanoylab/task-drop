import { createHash, randomBytes } from "node:crypto";

// The raw token is shown to the owner once at creation time and never
// persisted — only its hash is stored (SPEC.md: "Store only a hash of the
// token, never the raw token"). It's high-entropy random bytes, not a
// password, so a fast deterministic hash is the right tool for exact-match
// lookup by /p/{token} — no need for bcrypt's slow KDF here.
export function generateAccessToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
