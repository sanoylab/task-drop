import { expect, test } from "@playwright/test";

// SPEC.md's first required critical path: "anonymous submit with an
// attachment." Deferred from P3.9 until P4.5 shipped the real submit form
// (see docs/decisions.md) rather than building a throwaway stub project/
// link path just for this test. Project + access link are created through
// the real owner API (not a DB backdoor) so this stays a genuine black-box
// check of the app; "changeme123" is the documented dev-only owner password
// from .env.local's comment, matching OWNER_PASSWORD_HASH there.
const OWNER_EMAIL = "owner@example.com";
const OWNER_PASSWORD = "changeme123";

test("anonymous client can submit a request with a pasted screenshot in one sitting", async ({
  page,
  request,
  browser,
}) => {
  const loginResponse = await request.post("/api/auth/login", {
    data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
  });
  expect(loginResponse.ok()).toBe(true);

  const projectResponse = await request.post("/api/projects", {
    data: { name: `E2E Anonymous Submit ${Date.now()}` },
  });
  expect(projectResponse.ok()).toBe(true);
  const { project } = await projectResponse.json();

  const linkResponse = await request.post(`/api/projects/${project.id}/access-links`, {
    data: { label: "e2e anonymous submit" },
  });
  expect(linkResponse.ok()).toBe(true);
  const { token } = await linkResponse.json();

  // From here on, act as a brand-new anonymous visitor: a fresh browser
  // context with none of the owner's cookies, exactly like a client
  // opening the share link for the first time.
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();

  await clientPage.goto(`/p/${token}`);
  await clientPage.fill("#client-name", "Jordan Lee");
  await clientPage.fill("#client-email", "jordan@example.com");
  await clientPage.getByRole("button", { name: /continue/i }).click();
  await clientPage.getByRole("link", { name: /report something/i }).click();

  await clientPage.fill("#title", "Checkout button is unresponsive on mobile Safari");
  await clientPage.fill("#description", "Tapping Checkout does nothing on iPhone.");

  // The primary capture path SPEC.md calls out: paste a screenshot
  // anywhere in the form, no explicit "attach" step.
  await clientPage.evaluate(async () => {
    const base64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const file = new File([bytes], "pasted.png", { type: "image/png" });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    document
      .querySelector("#title")!
      .dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dataTransfer }));
  });
  await clientPage.waitForSelector('[aria-label="Remove image"]');

  await clientPage.getByRole("button", { name: /^submit$/i }).click();

  await expect(clientPage.getByText("Thanks — you're all set")).toBeVisible();
  const shortRefText = await clientPage.locator("span.font-mono").textContent();
  expect(shortRefText).toMatch(new RegExp(`^${project.code}-\\d+$`));

  await clientPage.getByRole("link", { name: /back to the list/i }).click();
  await expect(clientPage.getByText("Checkout button is unresponsive on mobile Safari")).toBeVisible();

  await clientContext.close();
});
