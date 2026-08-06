import { describe, expect, it } from "vitest";
import { classifyAttachmentKind, isExecutableContentType, MAX_ATTACHMENT_SIZE_BYTES, MAX_UPLOAD_MB } from "./limits";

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
  // Was a flat 25 MB, from SPEC.md's assumption that bytes went browser -> S3
  // and never touched the app. With STORAGE_DRIVER=postgres they pass through
  // a Route Handler, and Vercel rejects bodies over 4.5 MB before our code
  // runs — so the default is now 4 MB, overridable for hosts without that cap.
  it("defaults to 4 MB, inside Vercel's 4.5 MB request body ceiling", () => {
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBe(4 * 1024 * 1024);
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });

  it("derives its byte count from the megabyte setting", () => {
    expect(MAX_ATTACHMENT_SIZE_BYTES).toBe(MAX_UPLOAD_MB * 1024 * 1024);
  });
});
