import type { TranscriptionProvider, TranscriptionResult } from "./provider";

// Default provider — no API key, no network call, no real transcription.
// Always fails cleanly rather than fabricating text; the caller
// (lib/transcribe/service.ts) turns that into transcriptStatus="failed",
// which is what "the app behaves normally when [no provider is] configured"
// (SPEC.md's acceptance criteria) means: no crash, just nothing to show.
export class NoopTranscriptionProvider implements TranscriptionProvider {
  async transcribe(): Promise<TranscriptionResult> {
    throw new Error("No transcription provider is configured.");
  }
}
