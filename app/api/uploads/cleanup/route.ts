import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { cleanupStalePendingUploads } from "@/lib/uploads/service";

// Triggered daily by Vercel Cron (see vercel.json). Vercel signs cron
// requests with `Authorization: Bearer $CRON_SECRET` automatically when
// CRON_SECRET is set as a project env var — check it so this data-mutating
// route isn't otherwise-anonymously callable.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return apiError(401, "Not authorized.");
  }

  const deletedCount = await cleanupStalePendingUploads();
  return NextResponse.json({ deletedCount });
}
