import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { flushPendingNotifications } from "@/lib/notify/service";

// Same CRON_SECRET convention as /api/uploads/cleanup. Vercel's cron
// scheduler is the intended trigger (see vercel.json); frequent enough to
// make SPEC.md's "coalescing... inside a few minutes" actually mean a few
// minutes rather than a full day — see docs/decisions.md for the Hobby-plan
// cron-frequency caveat this implies.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return apiError(401, "Not authorized.");
  }

  const sentCount = await flushPendingNotifications();
  return NextResponse.json({ sentCount });
}
