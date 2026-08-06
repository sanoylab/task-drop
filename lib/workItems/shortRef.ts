import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";

// Must run inside the same transaction that inserts the work item, so a
// rolled-back insert doesn't leave a "used" gap that matters, and so two
// concurrent inserts can never observe the same itemSeq — the UPDATE's row
// lock serializes them at the database level.
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function generateShortRef(tx: Transaction, projectId: string): Promise<string> {
  const [row] = await tx
    .update(projects)
    .set({ itemSeq: sql`${projects.itemSeq} + 1` })
    .where(eq(projects.id, projectId))
    .returning({ code: projects.code, itemSeq: projects.itemSeq });

  if (!row) throw new Error(`Project ${projectId} not found`);
  return `${row.code}-${row.itemSeq}`;
}
