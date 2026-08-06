import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { rateLimits } from "@/db/schema";
import { clientIpFrom, consumeRateLimit, currentWindowStart, maxPostsPerDay } from "./service";

describe("rate limiting", () => {
  const keys: string[] = [];
  const key = () => {
    const k = `test:${randomUUID()}`;
    keys.push(k);
    return k;
  };

  afterEach(async () => {
    while (keys.length) {
      await db.delete(rateLimits).where(eq(rateLimits.key, keys.pop()!));
    }
    delete process.env.MAX_POSTS_PER_DAY;
  });

  describe("maxPostsPerDay", () => {
    it("defaults to 100 when unset or nonsense", () => {
      delete process.env.MAX_POSTS_PER_DAY;
      expect(maxPostsPerDay()).toBe(100);
      process.env.MAX_POSTS_PER_DAY = "not-a-number";
      expect(maxPostsPerDay()).toBe(100);
    });

    it("reads the configured value", () => {
      process.env.MAX_POSTS_PER_DAY = "50";
      expect(maxPostsPerDay()).toBe(50);
    });

    // 0 means "freeze submissions", which is a real thing to want — it must
    // not silently fall back to the default.
    it("honours an explicit 0", () => {
      process.env.MAX_POSTS_PER_DAY = "0";
      expect(maxPostsPerDay()).toBe(0);
    });
  });

  describe("currentWindowStart", () => {
    it("is midnight UTC of the given day", () => {
      const start = currentWindowStart(new Date("2026-08-06T23:59:59.000Z"));
      expect(start.toISOString()).toBe("2026-08-06T00:00:00.000Z");
    });

    it("rolls over at the UTC day boundary", () => {
      const before = currentWindowStart(new Date("2026-08-06T23:59:59.000Z"));
      const after = currentWindowStart(new Date("2026-08-07T00:00:00.000Z"));
      expect(before.toISOString()).not.toBe(after.toISOString());
    });
  });

  describe("consumeRateLimit", () => {
    it("allows up to the limit and blocks the one after", async () => {
      const k = key();
      for (let i = 1; i <= 3; i += 1) {
        const result = await consumeRateLimit([k], 3);
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(3 - i);
      }

      const blocked = await consumeRateLimit([k], 3);
      expect(blocked.allowed).toBe(false);
      expect(blocked.remaining).toBe(0);
    });

    it("blocks everything when the limit is 0", async () => {
      const result = await consumeRateLimit([key()], 0);
      expect(result.allowed).toBe(false);
    });

    // Per-link and per-IP together: exceeding either one blocks the request.
    it("fails when any single key is over the limit", async () => {
      const busy = key();
      const fresh = key();
      await consumeRateLimit([busy], 1);

      const result = await consumeRateLimit([busy, fresh], 1);
      expect(result.allowed).toBe(false);
    });

    it("keeps separate counters per key", async () => {
      const a = key();
      const b = key();
      await consumeRateLimit([a], 2);
      await consumeRateLimit([a], 2);

      const other = await consumeRateLimit([b], 2);
      expect(other.allowed).toBe(true);
      expect(other.remaining).toBe(1);
    });

    // The counter has to survive concurrency: a read-then-write would let two
    // simultaneous submissions both see 0 and both write 1.
    it("counts atomically under concurrent calls", async () => {
      const k = key();
      const results = await Promise.all(
        Array.from({ length: 10 }, () => consumeRateLimit([k], 4)),
      );
      expect(results.filter((r) => r.allowed)).toHaveLength(4);

      const row = await db.query.rateLimits.findFirst({ where: eq(rateLimits.key, k) });
      expect(row?.count).toBe(10);
    });

    it("reports when the window resets", async () => {
      const now = new Date("2026-08-06T10:00:00.000Z");
      const result = await consumeRateLimit([key()], 5, now);
      expect(result.resetsAt.toISOString()).toBe("2026-08-07T00:00:00.000Z");
    });
  });

  describe("clientIpFrom", () => {
    it("takes the first address from x-forwarded-for", () => {
      const request = new Request("http://test", {
        headers: { "x-forwarded-for": "203.0.113.7, 70.41.3.18" },
      });
      expect(clientIpFrom(request)).toBe("203.0.113.7");
    });

    it("falls back to x-real-ip, then to a shared bucket", () => {
      expect(clientIpFrom(new Request("http://test", { headers: { "x-real-ip": "198.51.100.5" } }))).toBe(
        "198.51.100.5",
      );
      // Never returns empty: a missing header must degrade to one shared
      // counter, not to no limit at all.
      expect(clientIpFrom(new Request("http://test"))).toBe("unknown");
    });
  });
});
