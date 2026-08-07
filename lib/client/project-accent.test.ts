import { describe, expect, it } from "vitest";
import { projectHue, projectInitials } from "./project-accent";

describe("projectHue", () => {
  it("is stable for the same code", () => {
    expect(projectHue({ code: "DEMO" })).toBe(projectHue({ code: "DEMO" }));
  });

  it("gives different codes different hues", () => {
    const hues = new Set(["DEMO", "ACME", "NORT", "ZZZ1", "AB12"].map((code) => projectHue({ code })));
    // Not a guarantee of zero collisions in general, just that it isn't
    // constant — a hash returning one value would make every project identical
    // again, which is the bug this exists to fix.
    expect(hues.size).toBeGreaterThan(3);
  });

  it("always returns a usable hue", () => {
    for (const code of ["A", "", "DEMO", "a-very-long-project-code-here"]) {
      const hue = projectHue({ code });
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
      expect(Number.isFinite(hue)).toBe(true);
    }
  });

  it("prefers an explicitly configured colour over the hash", () => {
    // #ff0000 is hue 0, #00ff00 is 120, #0000ff is 240.
    expect(projectHue({ code: "DEMO", color: "#ff0000" })).toBe(0);
    expect(projectHue({ code: "DEMO", color: "#00ff00" })).toBe(120);
    expect(projectHue({ code: "DEMO", color: "#0000ff" })).toBe(240);
  });

  it("accepts shorthand hex and a missing #", () => {
    expect(projectHue({ code: "DEMO", color: "#0f0" })).toBe(120);
    expect(projectHue({ code: "DEMO", color: "00ff00" })).toBe(120);
  });

  it("falls back to the hash when the colour is unusable", () => {
    const fallback = projectHue({ code: "DEMO" });
    expect(projectHue({ code: "DEMO", color: "" })).toBe(fallback);
    expect(projectHue({ code: "DEMO", color: "not-a-colour" })).toBe(fallback);
    expect(projectHue({ code: "DEMO", color: null })).toBe(fallback);
  });

  it("handles a grey, which has no meaningful hue, without producing NaN", () => {
    expect(projectHue({ code: "DEMO", color: "#808080" })).toBe(0);
  });
});

describe("projectInitials", () => {
  it("takes the first letter of the first two words", () => {
    expect(projectInitials("Acme Website Redesign")).toBe("AW");
  });

  it("takes two characters from a single word", () => {
    expect(projectInitials("Northwind")).toBe("NO");
  });

  it("copes with extra whitespace and empty input", () => {
    expect(projectInitials("  Acme   Website  ")).toBe("AW");
    expect(projectInitials("")).toBe("?");
    expect(projectInitials("   ")).toBe("?");
  });

  it("handles a one-character name", () => {
    expect(projectInitials("X")).toBe("X");
  });
});
