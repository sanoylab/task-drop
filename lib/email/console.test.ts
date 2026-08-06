import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsoleEmailSender } from "./console";

describe("ConsoleEmailSender", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs the email instead of sending it", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await new ConsoleEmailSender().send({ to: "jordan@example.com", subject: "Hi", body: "It's ready." });

    expect(logSpy).toHaveBeenCalledOnce();
    const [line] = logSpy.mock.calls[0];
    expect(line).toContain("jordan@example.com");
    expect(line).toContain("Hi");
    expect(line).toContain("It's ready.");
  });
});
