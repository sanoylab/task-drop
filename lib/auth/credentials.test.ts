import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verifyOwnerCredentials } from "./credentials";

// Stubs its own OWNER_EMAIL/OWNER_PASSWORD_HASH rather than relying on
// .env.local's dev values, so this doesn't break if that gitignored file's
// contents ever change.
const TEST_EMAIL = "owner@example.com";
const TEST_PASSWORD = "correct horse battery staple";
let originalEmail: string | undefined;
let originalHash: string | undefined;

beforeEach(async () => {
  originalEmail = process.env.OWNER_EMAIL;
  originalHash = process.env.OWNER_PASSWORD_HASH;
  process.env.OWNER_EMAIL = TEST_EMAIL;
  process.env.OWNER_PASSWORD_HASH = await bcrypt.hash(TEST_PASSWORD, 10);
});

afterEach(() => {
  process.env.OWNER_EMAIL = originalEmail;
  process.env.OWNER_PASSWORD_HASH = originalHash;
});

describe("verifyOwnerCredentials", () => {
  it("accepts the right email and password", async () => {
    await expect(verifyOwnerCredentials(TEST_EMAIL, TEST_PASSWORD)).resolves.toBe(true);
  });

  it("is case-insensitive on email", async () => {
    await expect(verifyOwnerCredentials(TEST_EMAIL.toUpperCase(), TEST_PASSWORD)).resolves.toBe(
      true,
    );
  });

  it("rejects the wrong password", async () => {
    await expect(verifyOwnerCredentials(TEST_EMAIL, "wrong")).resolves.toBe(false);
  });

  it("rejects an unknown email", async () => {
    await expect(
      verifyOwnerCredentials("someone-else@example.com", TEST_PASSWORD),
    ).resolves.toBe(false);
  });
});
