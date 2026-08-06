import { expect, test } from "@playwright/test";

// Placeholder until Phase 3/4 add the two required critical paths (anonymous
// submit with an attachment, access-link revocation returning 404). Confirms
// the e2e harness itself — server boot, DB connectivity — actually works.
test("health check reports ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ ok: true, database: "ok" });
});
