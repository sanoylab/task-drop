import { describe, expect, it } from "vitest";
import { classifyAttachmentKind, isExecutableContentType, MAX_ATTACHMENT_SIZE_BYTES } from "./limits";

describe("classifyAttachmentKind", () => {
  it("classifies image/* as image", () => {
    expect(classifyAttachmentKind("image/png")).toBe("image");
  });

  it("classifies audio/* as audio", () => {
    expect(classifyAttachmentKind("audio/webm")).toBe("audio");
  });

  it("classifies everything else as file", () => {
    expect(classifyAttachmentKind("application/pdf")).toBe("file");
    expect(classifyAttachmentKind("text/plain")).toBe("file");
  });
});

describe("isExecutableContentType", () => {
  it("rejects known executable content types", () => {
    expect(isExecutableContentType("application/x-msdownload")).toBe(true);
    expect(isExecutableContentType("application/x-sh")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isExecutableContentType("Application/X-MSDownload")).toBe(true);
  });

  it("allows ordinary content types", () => {
    expect(isExecutableContentType("image/png")).toBe(false);
    expect(isExecutableContentType("application/pdf")).toBe(false);
  });
});

describe("MAX_ATTACHMENT_SIZE_BYTES", () => {
  it("is 25 MB", () => {
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBe(25 * 1024 * 1024);
  });
});
