import { describe, expect, it } from "vitest";
import { AUDIO_MIME_CANDIDATES, pickSupportedAudioMimeType } from "./audio";

describe("pickSupportedAudioMimeType", () => {
  it("prefers audio/webm when both are supported (desktop Chrome/Firefox)", () => {
    const result = pickSupportedAudioMimeType(AUDIO_MIME_CANDIDATES, () => true);
    expect(result).toBe("audio/webm");
  });

  it("falls back to audio/mp4 when webm isn't supported (iOS Safari)", () => {
    const result = pickSupportedAudioMimeType(AUDIO_MIME_CANDIDATES, (type) => type === "audio/mp4");
    expect(result).toBe("audio/mp4");
  });

  it("returns undefined when nothing is supported", () => {
    const result = pickSupportedAudioMimeType(AUDIO_MIME_CANDIDATES, () => false);
    expect(result).toBeUndefined();
  });
});
