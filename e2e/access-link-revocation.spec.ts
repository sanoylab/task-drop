import { expect, test } from "@playwright/test";

// SPEC.md's second required critical path: "access link revocation
// returning 404." Same real-API setup approach as anonymous-submit.spec.ts
// — no DB backdoor, genuine black-box check.
const OWNER_EMAIL = "owner@example.com";
const OWNER_PASSWORD = "changeme123";

test("revoking an access link makes its client URL 404 on the next request", async ({ request, browser }) => {
  const loginResponse = await request.post("/api/auth/login", {
    data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
  });
  expect(loginResponse.ok()).toBe(true);

  const projectResponse = await request.post("/api/projects", {
    data: { name: `E2E Revocation ${Date.now()}` },
  });
  expect(projectResponse.ok()).toBe(true);
  const { project } = await projectResponse.json();

  const linkResponse = await request.post(`/api/projects/${project.id}/access-links`, {
    data: { label: "e2e revocation" },
  });
  expect(linkResponse.ok()).toBe(true);
  const { accessLink, token } = await linkResponse.json();

  // Confirm the link works before revocation, from a fresh anonymous
  // context — a real client visiting for the first time.
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  const firstVisit = await clientPage.goto(`/p/${token}`);
  expect(firstVisit?.status()).toBe(200);
  // First-ever visit lands on the identity capture form (IdentityGate),
  // not the project content itself — confirms this, not the token/cookie
  // mechanics under test, which is checked on revocation below instead.
  await expect(clientPage.getByText("Before you get started")).toBeVisible();

  const revokeResponse = await request.post(`/api/access-links/${accessLink.id}/revoke`);
  expect(revokeResponse.ok()).toBe(true);

  // The literal acceptance line: revoking makes the client URL 404 on the
  // very next request, even though this browser already had a valid
  // session cookie for it from the first visit above.
  const secondVisit = await clientPage.goto(`/p/${token}`);
  expect(secondVisit?.status()).toBe(404);

  await clientContext.close();
});
