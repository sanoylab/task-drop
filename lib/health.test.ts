import { describe, expect, it } from "vitest";
import { checkHealth } from "./health";

// Requires the local Docker Postgres (docker compose up -d) to be running;
// `npm run verify` ensures that itself before running tests.
describe("checkHealth", () => {
  it("reports the database as reachable", async () => {
    const health = await checkHealth();
    expect(health).toEqual({ ok: true, database: "ok" });
  });
});
