import { beforeEach, describe, expect, it, vi } from "vitest";
import { putFileWithProgress, uploadAttachment, UploadError, type XHRFactory } from "./client";

function jsonResponse(body: unknown, ok = true, status = ok ? 200 : 400): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as Response;
}

const baseAttachment = {
  id: "11111111-1111-1111-1111-111111111111",
  projectId: "22222222-2222-2222-2222-222222222222",
  workItemId: null,
  commentId: null,
  fileName: "screenshot.png",
  contentType: "image/png",
  sizeBytes: 1234,
  storageKey: "abc",
  width: null,
  height: null,
  durationSeconds: null,
  transcriptText: null,
  transcriptStatus: "none",
  uploadStatus: "pending",
  createdAt: "2026-08-05T00:00:00.000Z",
  deletedAt: null,
  kind: "image" as const,
};

class FakeXHR {
  method = "";
  url = "";
  status = 200;
  private uploadListeners: Record<string, Array<(event: { lengthComputable: boolean; loaded: number; total: number }) => void>> = {};
  private listeners: Record<string, Array<() => void>> = {};
  upload = {
    addEventListener: (type: string, cb: (event: { lengthComputable: boolean; loaded: number; total: number }) => void) => {
      (this.uploadListeners[type] ??= []).push(cb);
    },
  };
  static shouldFail = false;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader() {}
  addEventListener(type: string, cb: () => void) {
    (this.listeners[type] ??= []).push(cb);
  }
  send() {
    queueMicrotask(() => {
      this.uploadListeners.progress?.forEach((cb) => cb({ lengthComputable: true, loaded: 50, total: 100 }));
      if (FakeXHR.shouldFail) {
        this.status = 500;
        this.listeners.load?.forEach((cb) => cb());
        return;
      }
      this.status = 200;
      this.listeners.load?.forEach((cb) => cb());
    });
  }
}

const fakeXhrFactory: XHRFactory = () => new FakeXHR() as unknown as XMLHttpRequest;

describe("putFileWithProgress", () => {
  beforeEach(() => {
    FakeXHR.shouldFail = false;
  });

  it("reports progress and resolves on a successful PUT", async () => {
    const progress: number[] = [];
    await putFileWithProgress("https://example.test/put", new Blob(["x"]), "image/png", (fraction) => progress.push(fraction), fakeXhrFactory);
    expect(progress).toEqual([0.5, 1]);
  });

  it("rejects with UploadError on a non-2xx status", async () => {
    FakeXHR.shouldFail = true;
    await expect(
      putFileWithProgress("https://example.test/put", new Blob(["x"]), "image/png", () => {}, fakeXhrFactory),
    ).rejects.toThrow(UploadError);
  });
});

describe("uploadAttachment", () => {
  beforeEach(() => {
    FakeXHR.shouldFail = false;
    vi.restoreAllMocks();
  });

  function makeFile(overrides: Partial<{ name: string; type: string; content: string }> = {}) {
    const content = overrides.content ?? "x".repeat(10);
    return new File([content], overrides.name ?? "screenshot.png", { type: overrides.type ?? "image/png" });
  }

  it("presigns, uploads, measures dimensions, and completes for an image", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ attachment: baseAttachment, uploadUrl: "https://example.test/put" }))
      .mockResolvedValueOnce(
        jsonResponse({ attachment: { ...baseAttachment, uploadStatus: "complete", width: 100, height: 200 } }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const measureImage = vi.fn().mockResolvedValue({ width: 100, height: 200 });
    const progress: number[] = [];

    const result = await uploadAttachment({
      projectId: baseAttachment.projectId,
      file: makeFile(),
      onProgress: (fraction) => progress.push(fraction),
      xhrFactory: fakeXhrFactory,
      measureImage,
    });

    expect(measureImage).toHaveBeenCalledOnce();
    expect(progress).toEqual([0.5, 1]);
    expect(result.uploadStatus).toBe("complete");
    expect(result.width).toBe(100);

    const presignCall = fetchMock.mock.calls[0];
    expect(presignCall[0]).toBe("/api/uploads/presign");
    const presignBody = JSON.parse(presignCall[1].body);
    expect(presignBody).toMatchObject({ projectId: baseAttachment.projectId, contentType: "image/png" });

    const completeCall = fetchMock.mock.calls[1];
    expect(completeCall[0]).toBe("/api/uploads/complete");
    const completeBody = JSON.parse(completeCall[1].body);
    expect(completeBody).toMatchObject({ id: baseAttachment.id, width: 100, height: 200 });
  });

  it("skips dimension measuring for non-image kinds", async () => {
    const fileAttachment = { ...baseAttachment, kind: "file" as const, contentType: "application/pdf" };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ attachment: fileAttachment, uploadUrl: "https://example.test/put" }))
      .mockResolvedValueOnce(jsonResponse({ attachment: { ...fileAttachment, uploadStatus: "complete" } }));
    vi.stubGlobal("fetch", fetchMock);

    const measureImage = vi.fn();

    await uploadAttachment({
      projectId: baseAttachment.projectId,
      file: makeFile({ name: "notes.pdf", type: "application/pdf" }),
      xhrFactory: fakeXhrFactory,
      measureImage,
    });

    expect(measureImage).not.toHaveBeenCalled();
    const completeBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(completeBody).toEqual({ id: baseAttachment.id });
  });

  it("passes an explicit durationSeconds through to complete for a voice memo", async () => {
    const audioAttachment = { ...baseAttachment, kind: "audio" as const, contentType: "audio/webm" };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ attachment: audioAttachment, uploadUrl: "https://example.test/put" }))
      .mockResolvedValueOnce(
        jsonResponse({ attachment: { ...audioAttachment, uploadStatus: "complete", durationSeconds: 42 } }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const measureImage = vi.fn();

    const result = await uploadAttachment({
      projectId: baseAttachment.projectId,
      file: makeFile({ name: "voice-memo", type: "audio/webm" }),
      durationSeconds: 42,
      xhrFactory: fakeXhrFactory,
      measureImage,
    });

    expect(measureImage).not.toHaveBeenCalled();
    expect(result.durationSeconds).toBe(42);
    const completeBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(completeBody).toEqual({ id: audioAttachment.id, durationSeconds: 42 });
  });

  it("rejects oversized files without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const bigFile = makeFile();
    Object.defineProperty(bigFile, "size", { value: 26 * 1024 * 1024 });

    await expect(
      uploadAttachment({ projectId: baseAttachment.projectId, file: bigFile, xhrFactory: fakeXhrFactory }),
    ).rejects.toThrow(/too large/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects executable content types without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      uploadAttachment({
        projectId: baseAttachment.projectId,
        file: makeFile({ name: "tool.exe", type: "application/x-msdownload" }),
        xhrFactory: fakeXhrFactory,
      }),
    ).rejects.toThrow(/isn't allowed/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("propagates a presign failure without attempting the PUT", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ error: "Not found." }, false, 404));
    vi.stubGlobal("fetch", fetchMock);
    const xhrFactory = vi.fn(fakeXhrFactory);

    await expect(
      uploadAttachment({ projectId: baseAttachment.projectId, file: makeFile(), xhrFactory }),
    ).rejects.toThrow("Not found.");
    expect(xhrFactory).not.toHaveBeenCalled();
  });

  it("propagates a PUT failure without calling complete", async () => {
    FakeXHR.shouldFail = true;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ attachment: baseAttachment, uploadUrl: "https://example.test/put" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      uploadAttachment({ projectId: baseAttachment.projectId, file: makeFile(), xhrFactory: fakeXhrFactory }),
    ).rejects.toThrow(UploadError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
