import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";

// Short uppercase prefix for shortRef ("Acme Website" -> "ACM" -> "ACM-14").
// Falls back to "PRJ" for names with no letters at all (e.g. all-numeric).
export function baseCodeFromName(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  return letters.slice(0, 3) || "PRJ";
}

export async function generateUniqueProjectCode(name: string): Promise<string> {
  const base = baseCodeFromName(name);
  let candidate = base;
  let suffix = 1;
  for (;;) {
    const existing = await db.query.projects.findFirst({
      where: eq(projects.code, candidate),
      columns: { id: true },
    });
    if (!existing) return candidate;
    suffix += 1;
    candidate = `${base}${suffix}`;
  }
}
