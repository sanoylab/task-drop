import { describe, expect, it } from "vitest";
import { formatBytes } from "./format";

describe("formatBytes", () => {
  it("shows bytes under 1 KB with no decimal", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(500)).toBe("500 B");
  });

  it("shows one decimal place under 10 units", () => {
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
  });

  it("rounds to a whole number at 10 units and above", () => {
    expect(formatBytes(15 * 1024)).toBe("15 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
  });

  it("scales up through the largest unit", () => {
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe("2 GB");
  });
});
