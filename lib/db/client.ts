import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";

// The only DB configuration input, per CLAUDE.md — never PGHOST/PGUSER/etc,
// never assembled from parts.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// Module-level singleton so it survives warm serverless invocations. max: 1,
// an idle timeout, and prepare: false are required by the hosting
// constraints in CLAUDE.md (small Postgres instance, many cold serverless
// invocations opening connections).
const queryClient = postgres(connectionString, {
  max: 1,
  idle_timeout: 20,
  prepare: false,
});

export const db = drizzle(queryClient, { schema });
