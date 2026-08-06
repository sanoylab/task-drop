import { afterEach, describe, expect, it, vi } from "vitest";
import { NtfyNotifier } from "./ntfy";

describe("NtfyNotifier", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("POSTs the message to the topic's ntfy.sh URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await new NtfyNotifier("my-topic").send("hello world");

    expect(fetchMock).toHaveBeenCalledWith("https://ntfy.sh/my-topic", {
      method: "POST",
      body: "hello world",
    });
  });

  it("throws when the send fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(new NtfyNotifier("my-topic").send("hello")).rejects.toThrow("ntfy send failed: 500");
  });
});
