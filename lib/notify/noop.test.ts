import { describe, expect, it } from "vitest";
import type { Notifier } from "./notifier";
import { NoopNotifier } from "./noop";

describe("NoopNotifier", () => {
  it("resolves without doing anything", async () => {
    // Declared as Notifier, not NoopNotifier: the interface requires
    // send(message: string), which NoopNotifier satisfies structurally
    // (a zero-param method safely ignores extra call-site args) without
    // declaring an unused parameter of its own — same as
    // NoopTranscriptionProvider's precedent.
    const notifier: Notifier = new NoopNotifier();
    await expect(notifier.send("hello")).resolves.toBeUndefined();
  });
});
