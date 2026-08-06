import { describe, expect, it } from "vitest";

// Regression test for a real bug: Next's env loader (@next/env, used by
// both the app and vitest.setup.ts) expands unescaped `$word` as a variable
// reference. A bcrypt hash is made almost entirely of `$`-delimited
// segments, so loading it unescaped silently truncates it to whatever
// follows the last unresolvable reference — verifyOwnerCredentials then
// never matches, with no error to point at the cause. .env.local must
// escape every `$` in OWNER_PASSWORD_HASH as `\$`; this asserts the value
// actually seen at runtime looks like a real bcrypt hash, not a mangled
// fragment of one.
describe("OWNER_PASSWORD_HASH env loading", () => {
  it("is a well-formed bcrypt hash, not truncated by $-expansion", () => {
    const hash = process.env.OWNER_PASSWORD_HASH;
    if (!hash) return; // not configured locally; nothing to regress against
    expect(hash).toMatch(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/);
  });
});
