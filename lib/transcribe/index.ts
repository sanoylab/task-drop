import { NoopTranscriptionProvider } from "./noop";
import type { TranscriptionProvider } from "./provider";

export type { TranscriptionInput, TranscriptionProvider, TranscriptionResult } from "./provider";

// TRANSCRIPTION_PROVIDER selects the implementation, same convention as
// S3_* driving lib/storage/ — "none" (the .env.example default) needs no API
// key at all. Real providers get added as new cases here as they're built.
export function getTranscriptionProvider(): TranscriptionProvider {
  const kind = process.env.TRANSCRIPTION_PROVIDER || "none";
  if (kind === "none") return new NoopTranscriptionProvider();
  throw new Error(`Unknown TRANSCRIPTION_PROVIDER: "${kind}".`);
}
