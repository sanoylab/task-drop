import type { NextConfig } from "next";

// Content-Security-Policy is set per-request by middleware.ts instead of
// here — it needs a fresh nonce on every response for Next's own inline
// hydration/streaming scripts and next-themes' flash-prevention script to be
// allowed under `script-src`, and static headers() output can't vary per
// request. See docs/decisions.md for the P1.12 CSP bug this replaced.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Voice memo capture (P3.6) and mobile camera capture (P4) need these for
  // same-origin use — not a blanket block.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
