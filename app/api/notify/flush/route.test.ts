import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "./route";

function getRequest(authHeader?: string) {
  return GET(new Request("http://localhost/api/notify/flush", { headers: authHeader ? { authorization: authHeader } : undefined }));
}

describe("GET /api/notify/flush", () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = "the-real-secret";
  });

  afterEach(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it("returns 401 without a matching CRON_SECRET", async () => {
    const response = await getRequest("Bearer wrong-secret");
    expect(response.status).toBe(401);
  });

  it("returns 401 when CRON_SECRET is unset, even with a header", async () => {
    delete process.env.CRON_SECRET;
    const response = await getRequest("Bearer anything");
    expect(response.status).toBe(401);
  });

  it("returns 200 with a matching secret", async () => {
    const response = await getRequest("Bearer the-real-secret");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(typeof body.sentCount).toBe("number");
  });
});
