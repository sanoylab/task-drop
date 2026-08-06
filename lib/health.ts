import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

export type HealthStatus = {
  ok: boolean;
  database: "ok" | "error";
};

export async function checkHealth(): Promise<HealthStatus> {
  try {
    await db.execute(sql`select 1`);
    return { ok: true, database: "ok" };
  } catch {
    return { ok: false, database: "error" };
  }
}
