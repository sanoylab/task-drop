export type TranscriptionInput = {
  // A fetchable URL, not a storage key — keeps providers decoupled from
  // lib/storage/ (and its "no @aws-sdk import outside this directory" rule
  // in CLAUDE.md). The service layer resolves a presigned GET before
  // calling the provider.
  downloadUrl: string;
  contentType: string;
};

export type TranscriptionResult = {
  text: string;
};

// SPEC.md: "Put it behind a TranscriptionProvider interface with a no-op
// implementation as the default so the app runs with no API key
// configured." Real implementations (Whisper, Deepgram, etc.) live
// alongside noop.ts and get selected by lib/transcribe/index.ts.
export interface TranscriptionProvider {
  transcribe(input: TranscriptionInput): Promise<TranscriptionResult>;
}
