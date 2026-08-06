import { describe, expect, it } from "vitest";
import { getFileIconKind } from "./file-icon";

describe("getFileIconKind", () => {
  it("recognizes PDFs", () => {
    expect(getFileIconKind("application/pdf")).toBe("pdf");
  });

  it("recognizes spreadsheets", () => {
    expect(getFileIconKind("text/csv")).toBe("spreadsheet");
    expect(getFileIconKind("application/vnd.ms-excel")).toBe("spreadsheet");
  });

  it("recognizes archives", () => {
    expect(getFileIconKind("application/zip")).toBe("archive");
  });

  it("recognizes plain text", () => {
    expect(getFileIconKind("text/plain")).toBe("text");
  });

  it("falls back to generic for anything unrecognized", () => {
    expect(getFileIconKind("application/octet-stream")).toBe("generic");
  });
});
