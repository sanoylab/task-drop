// SPEC.md's voice memo section: "check the supported mime type at runtime
// and fall back from `audio/webm` to `audio/mp4` rather than assuming" —
// iOS Safari has no `audio/webm` MediaRecorder support at all. Order matters:
// webm/opus first (smaller, and what Chrome/Firefox/desktop Safari support),
// mp4 as the fallback.
export const AUDIO_MIME_CANDIDATES = ["audio/webm", "audio/mp4"];

export type IsTypeSupported = (type: string) => boolean;

const defaultIsTypeSupported: IsTypeSupported = (type) =>
  typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type);

export function pickSupportedAudioMimeType(
  candidates: readonly string[] = AUDIO_MIME_CANDIDATES,
  isTypeSupported: IsTypeSupported = defaultIsTypeSupported,
): string | undefined {
  return candidates.find((candidate) => isTypeSupported(candidate));
}
