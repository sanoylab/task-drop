import { afterEach, describe, expect, it, vi } from "vitest";
import { ResendEmailSender } from "./resend";

describe("ResendEmailSender", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("POSTs to Resend's API with the expected shape", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await new ResendEmailSender("re_test_key", "TaskDrop <noreply@example.com>").send({
      to: "jordan@example.com",
      subject: "DEMO-1: Done",
      body: "Your report is done.",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer re_test_key" }),
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({
      from: "TaskDrop <noreply@example.com>",
      to: "jordan@example.com",
      subject: "DEMO-1: Done",
      text: "Your report is done.",
    });
  });

  it("throws when the send fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422 }));
    await expect(
      new ResendEmailSender("key", "from@example.com").send({ to: "a@b.com", subject: "s", body: "b" }),
    ).rejects.toThrow("Resend send failed: 422");
  });
});
