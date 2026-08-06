import { afterEach, describe, expect, it, vi } from "vitest";

const mockSend = vi.fn();
vi.mock("./index", () => ({
  getEmailSender: () => ({ send: mockSend }),
}));

const { maybeSendStatusChangeEmail } = await import("./statusChangeEmail");

describe("maybeSendStatusChangeEmail", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends for ready_to_test when the item has a submittedByEmail", async () => {
    await maybeSendStatusChangeEmail({
      submittedByEmail: "jordan@example.com",
      shortRef: "DEMO-1",
      title: "Login broken",
      status: "ready_to_test",
    });

    expect(mockSend).toHaveBeenCalledWith({
      to: "jordan@example.com",
      subject: "DEMO-1: Ready to test",
      body: 'Your report "Login broken" (DEMO-1) is now ready to test.',
    });
  });

  it("sends for done", async () => {
    await maybeSendStatusChangeEmail({
      submittedByEmail: "jordan@example.com",
      shortRef: "DEMO-1",
      title: "Login broken",
      status: "done",
    });
    expect(mockSend).toHaveBeenCalledOnce();
  });

  it("does not send when there is no submittedByEmail", async () => {
    await maybeSendStatusChangeEmail({
      submittedByEmail: null,
      shortRef: "DEMO-1",
      title: "Login broken",
      status: "done",
    });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("does not send for any status other than ready_to_test/done", async () => {
    for (const status of ["new", "in_progress", "needs_info", "declined"]) {
      await maybeSendStatusChangeEmail({
        submittedByEmail: "jordan@example.com",
        shortRef: "DEMO-1",
        title: "Login broken",
        status,
      });
    }
    expect(mockSend).not.toHaveBeenCalled();
  });
});
