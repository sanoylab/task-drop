"use client";

import { AlertCircle, Check, Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pickSupportedAudioMimeType } from "@/lib/uploads/audio";
import { type AttachmentRecord, UploadError, transcribeAttachment, uploadAttachment } from "@/lib/uploads/client";
import { MAX_VOICE_MEMO_SECONDS } from "@/lib/uploads/limits";
import { ProgressRing } from "./progress-ring";

type RecorderStatus = "idle" | "recording" | "uploading" | "done" | "error";

type VoiceRecorderProps = {
  projectId: string;
  onAttached?: (attachment: AttachmentRecord) => void;
  onRemoved?: (attachmentId: string) => void;
  className?: string;
};

function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

// SPEC.md: "In browser MediaRecorder, one record button, live timer and a
// simple level meter, stop, playback, re-record, discard. Max 3 minutes
// enforced on both sides." Upload starts the moment recording stops — same
// immediate-capture philosophy as PasteCaptureZone — with playback/re-record/
// discard staying available throughout and after.
export function VoiceRecorder({ projectId, onAttached, onRemoved, className }: VoiceRecorderProps) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [progress, setProgress] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<AttachmentRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    void audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;
    analyserRef.current = null;
    setLevel(0);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopMeter();
      stopTimer();
      releaseStream();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [releaseStream, stopMeter, stopTimer]);

  const runLevelMeter = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!analyserRef.current) return;
      analyser.getByteFrequencyData(data);
      const average = data.reduce((sum, value) => sum + value, 0) / data.length;
      setLevel(average / 255);
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);

  const finishRecording = useCallback(
    (blob: Blob, mimeType: string, durationSeconds: number) => {
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setStatus("uploading");
      setProgress(0);

      const file = new File([blob], "voice-memo", { type: mimeType });
      uploadAttachment({
        projectId,
        file,
        durationSeconds,
        onProgress: setProgress,
      })
        .then((completed) => {
          setAttachment(completed);
          setStatus("done");
          onAttached?.(completed);

          // SPEC.md: "After the upload completes, the client calls
          // POST /api/attachments/{id}/transcribe." Best-effort: with the
          // no-op default provider this settles on transcriptStatus=
          // "failed" and nothing renders — see lib/transcribe's decisions
          // log entry for why that's "behaves normally," not an error.
          setTranscribing(true);
          transcribeAttachment(completed.id)
            .then((withTranscript) => setAttachment(withTranscript))
            .catch(() => {})
            .finally(() => setTranscribing(false));
        })
        .catch((err: unknown) => {
          setError(err instanceof UploadError ? err.message : "Upload failed.");
          setStatus("error");
        });
    },
    [projectId, onAttached],
  );

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      if (!mimeType) {
        releaseStream();
        setError("Voice recording isn't supported in this browser.");
        setStatus("error");
        return;
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      if (typeof AudioContext !== "undefined") {
        const audioContext = new AudioContext();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioContextRef.current = audioContext;
        analyserRef.current = analyser;
        runLevelMeter();
      }

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        // Clamp to [1, MAX]: completeUploadInputSchema requires a positive
        // durationSeconds, but a tap-record-tap-stop recording rounds to 0.
        const elapsed = Math.min(
          Math.max(Math.round((Date.now() - startedAtRef.current) / 1000), 1),
          MAX_VOICE_MEMO_SECONDS,
        );
        const blob = new Blob(chunksRef.current, { type: mimeType });
        stopMeter();
        stopTimer();
        releaseStream();
        finishRecording(blob, mimeType, elapsed);
      });

      startedAtRef.current = Date.now();
      recorder.start();
      setStatus("recording");
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_VOICE_MEMO_SECONDS) mediaRecorderRef.current?.stop();
          return next;
        });
      }, 1000);
    } catch {
      setError("Microphone access was denied.");
      setStatus("error");
    }
  }, [finishRecording, releaseStream, runLevelMeter, stopMeter, stopTimer]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
  }, []);

  const reset = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreviewUrl(null);
    setStatus("idle");
    setElapsedSeconds(0);
    setProgress(0);
    setError(null);
    setTranscribing(false);
  }, []);

  const discard = useCallback(() => {
    if (attachment) onRemoved?.(attachment.id);
    setAttachment(null);
    reset();
  }, [attachment, onRemoved, reset]);

  const reRecord = useCallback(() => {
    if (attachment) onRemoved?.(attachment.id);
    setAttachment(null);
    reset();
    void startRecording();
  }, [attachment, onRemoved, reset, startRecording]);

  return (
    <div className={cn("space-y-2", className)}>
      {status === "idle" && (
        <Button type="button" variant="outline" size="sm" onClick={() => void startRecording()}>
          <Mic /> Record voice memo
        </Button>
      )}

      {status === "recording" && (
        <div className="flex items-center gap-3 rounded-lg border border-border p-2">
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-destructive" aria-hidden />
          <span className="font-mono text-sm tabular-nums">{formatTimer(elapsedSeconds)}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="img" aria-label="Microphone input level">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={stopRecording}>
            <Square /> Stop
          </Button>
        </div>
      )}

      {(status === "uploading" || status === "done") && previewUrl && (
        <div className="flex items-center gap-3 rounded-lg border border-border p-2">
          <audio controls src={previewUrl} className="h-8 flex-1" />
          {status === "uploading" && <ProgressRing progress={progress} size={24} />}
          {status === "done" && <Check className="size-4 shrink-0 text-primary" aria-label="Uploaded" />}
          <Button type="button" variant="ghost" size="icon-sm" onClick={reRecord} aria-label="Re-record">
            <RotateCcw className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" onClick={discard} aria-label="Discard voice memo">
            <Trash2 className="size-4" />
          </Button>
        </div>
      )}

      {status === "done" && transcribing && <p className="text-xs text-muted-foreground">Transcribing…</p>}

      {status === "done" && attachment?.transcriptStatus === "done" && attachment.transcriptText && (
        <details className="rounded-lg border border-border p-2 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Transcript</summary>
          <p className="mt-2 whitespace-pre-wrap">{attachment.transcriptText}</p>
        </details>
      )}

      {status === "error" && (
        <div className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
