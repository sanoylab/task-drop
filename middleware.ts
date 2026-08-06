import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// A static `script-src 'self'` (the original next.config.ts CSP) blocks every
// inline script Next.js itself emits for App Router streaming/hydration and
// next-themes' flash-prevention script — found by actually loading a page in
// a browser during P3.5's manual verification (`npm run build && npm run
// start` had never been checked past curl/header inspection). Per-request
// nonce + 'strict-dynamic' is Next's documented fix: it has to live in
// middleware because the nonce must be fresh per request, and both request
// and response need it — the request header so Server Components can read it
// (see app/layout.tsx's ThemeProvider), the response header so the browser
// enforces it.
// CLAUDE.md's portability hosting constraint: uploads/downloads go browser
// <-> object storage directly via presigned URLs, so `connect-src` has to
// allow whatever origin storage resolves to (MinIO locally; R2/B2/Supabase
// Storage in prod) — found the hard way when P3.5's manual browser
// verification hit a live CSP block on the presigned PUT to MinIO. Reads
// NEXT_PUBLIC_S3_ENDPOINT, not S3_ENDPOINT: Edge Middleware only inlines
// NEXT_PUBLIC_-prefixed vars at build time (confirmed by inspecting
// .next/server/middleware-manifest.json — plain S3_ENDPOINT never made it
// into the bundle). Not a secret either way — the browser already sees this
// origin in every presigned URL it's handed. Assumes path-style requests
// (`S3_FORCE_PATH_STYLE=true`, the documented default in .env.example),
// where every object URL stays on this one origin; a virtual-hosted-style
// provider (subdomain-per-bucket) would need a wildcard added here instead.
function getStorageOrigin(): string | null {
  const endpoint = process.env.NEXT_PUBLIC_S3_ENDPOINT;
  if (!endpoint) return null;
  try {
    return new URL(endpoint).origin;
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const storageOrigin = getStorageOrigin();
  const storageSrc = storageOrigin ? ` ${storageOrigin}` : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    // P4.6's AttachmentView renders <img>/<audio> pointed at
    // /api/attachments/{id}/download, which 307-redirects cross-origin to
    // storage — img-src/media-src need the storage origin too, not just
    // connect-src (which only covers the browser's own fetch/XHR PUT during
    // upload, P3.5's fallout entry).
    `img-src 'self' data: blob:${storageSrc}`,
    "font-src 'self' data:",
    `connect-src 'self'${storageSrc}`,
    `media-src 'self' blob:${storageSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Skip static assets/image optimization — nothing there executes a script
  // subject to CSP, and there's no need to burn a nonce/middleware pass on
  // every asset request.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
