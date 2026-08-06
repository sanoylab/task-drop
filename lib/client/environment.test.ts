import { describe, expect, it } from "vitest";
import { captureEnvironmentSnapshot } from "./environment";

describe("captureEnvironmentSnapshot", () => {
  it("returns undefined outside a browser (no window global)", () => {
    expect(captureEnvironmentSnapshot()).toBeUndefined();
  });
});
