import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { rateLimits } from "@/db/schema";

// CLAUDE.md's hosting constraint #3: "Rate limits, counters, locks live in
// Postgres (`rateLimits` table), not memory." Every invocation is cold and
// isolated on Vercel, so an in-process counter would reset constantly and
// count nothing.

const DEFAULT_MAX_POSTS_PER_DAY = 100;

export function maxPostsPerDay(): number {
  const raw = Number(process.env.MAX_POSTS_PER_DAY);
  // 0 is a legitimate value (freeze submissions) — only fall back when the
  // variable is missing or nonsense.
  return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_MAX_POSTS_PER_DAY;
}

// A UTC calendar day. Deliberately not a rolling 24h window: "100 posts a day"
// is a promise a person can reason about, and it resets at a predictable time
// rather than drifting with whenever they happened to start.
export function currentWindowStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetsAt: Date;
};

// Increments every key and reports whether they all stayed within the limit.
//
// The increment is a single atomic INSERT .. ON CONFLICT DO UPDATE returning
// the new count — read-then-write would let two concurrent submissions both
// read 99 and both write 100. Postgres serialises the upsert on the primary
// key instead.
export async function consumeRateLimit(
  keys: string[],
  limit: number,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const windowStart = currentWindowStart(now);
  const resetsAt = new Date(windowStart.getTime() + 24 * 60 * 60 * 1000);

  if (limit <= 0) {
    return { allowed: false, limit, remaining: 0, resetsAt };
  }

  let worstRemaining = Number.POSITIVE_INFINITY;
  let allowed = true;

  for (const key of keys) {
    const [row] = await db
      .insert(rateLimits)
      .values({ key, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        // References the existing row's value, so the increment happens inside
        // the same statement Postgres already serialises on the primary key.
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count });

    const count = Number(row?.count ?? 0);
    if (count > limit) allowed = false;
    worstRemaining = Math.min(worstRemaining, Math.max(0, limit - count));
  }

  return {
    allowed,
    limit,
    remaining: Number.isFinite(worstRemaining) ? worstRemaining : limit,
    resetsAt,
  };
}

// Vercel and most proxies put the real client address first in
// X-Forwarded-For. Falls back to a constant so a missing header degrades to
// "one shared bucket" rather than to no limit at all.
export function clientIpFrom(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}
