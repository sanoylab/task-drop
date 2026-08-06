"use client";

import { AlertCircle, Camera, Check, ImagePlus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type AttachmentRecord, UploadError, uploadAttachment } from "@/lib/uploads/client";
import { ProgressRing } from "./progress-ring";

type PendingImage = {
  localId: string;
  previewUrl: string;
  progress: number;
  status: "uploading" | "done" | "error";
  attachment?: AttachmentRecord;
  error?: string;
};

type PasteCaptureZoneProps = {
  projectId: string;
  // The consumer (submit form / comment box, once they exist in Phase 4/6)
  // tracks the attachment id list itself from these two callbacks — this
  // component owns only the in-progress upload UI, not form state.
  onAttached?: (attachment: AttachmentRecord) => void;
  onRemoved?: (attachmentId: string) => void;
  children?: ReactNode;
  className?: string;
};

let localIdCounter = 0;
function nextLocalId(): string {
  localIdCounter += 1;
  return `pending-${localIdCounter}`;
}

// SPEC.md: "A paste handler on the submit form and on the comment box ...
// paste is the primary path and the UI says so." Drag/drop and a file input
// (with a separate camera-capture input for the mobile affordance) are the
// fallbacks. Scoped to images only, matching SPEC.md's "Clipboard paste for
// images" — generic file attachments are P3.8's separate path.
export function PasteCaptureZone({ projectId, onAttached, onRemoved, children, className }: PasteCaptureZoneProps) {
  const [items, setItems] = useState<PendingImage[]>([]);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
      for (const file of imageFiles) {
        const localId = nextLocalId();
        const previewUrl = URL.createObjectURL(file);
        setItems((prev) => [...prev, { localId, previewUrl, progress: 0, status: "uploading" }]);

        uploadAttachment({
          projectId,
          file,
          onProgress: (fraction) => {
            setItems((prev) => prev.map((item) => (item.localId === localId ? { ...item, progress: fraction } : item)));
          },
        })
          .then((attachment) => {
            setItems((prev) => prev.map((item) => (item.localId === localId ? { ...item, status: "done", attachment } : item)));
            onAttached?.(attachment);
          })
          .catch((error: unknown) => {
            const message = error instanceof UploadError ? error.message : "Upload failed.";
            setItems((prev) => prev.map((item) => (item.localId === localId ? { ...item, status: "error", error: message } : item)));
          });
      }
    },
    [projectId, onAttached],
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length > 0) {
        event.preventDefault();
        addFiles(files);
      }
    },
    [addFiles],
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
    },
    [addFiles],
  );

  const removeItem = useCallback(
    (localId: string) => {
      setItems((prev) => {
        const item = prev.find((entry) => entry.localId === localId);
        if (item) {
          URL.revokeObjectURL(item.previewUrl);
          if (item.attachment) onRemoved?.(item.attachment.id);
        }
        return prev.filter((entry) => entry.localId !== localId);
      });
    },
    [onRemoved],
  );

  return (
    <div onPaste={handlePaste} onDrop={handleDrop} onDragOver={(event) => event.preventDefault()} className={cn("space-y-3", className)}>
      {children}

      <p className="text-sm text-muted-foreground">
        Paste a screenshot anywhere in this form, or{" "}
        <button type="button" onClick={() => galleryInputRef.current?.click()} className="text-primary underline underline-offset-2">
          choose images
        </button>
        .
      </p>

      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => galleryInputRef.current?.click()}>
          <ImagePlus /> Choose images
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => cameraInputRef.current?.click()}>
          <Camera /> Take photo
        </Button>
      </div>

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="Choose images from your device"
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label="Take a photo"
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-3" aria-label="Attached images">
          {items.map((item) => (
            <li key={item.localId} className="relative size-20 overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview URL, not an optimizable remote image */}
              <img src={item.previewUrl} alt="" className="size-full object-cover" />
              {item.status === "uploading" && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/60">
                  <ProgressRing progress={item.progress} />
                </div>
              )}
              {item.status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/80 p-1 text-center">
                  <AlertCircle className="size-4 text-destructive" />
                  <span className="text-[10px] leading-tight text-destructive">{item.error}</span>
                </div>
              )}
              {item.status === "done" && (
                <span className="absolute top-1 left-1 rounded-full bg-background/80 p-0.5">
                  <Check className="size-3 text-primary" aria-label="Uploaded" />
                </span>
              )}
              <button
                type="button"
                onClick={() => removeItem(item.localId)}
                aria-label="Remove image"
                className="absolute top-1 right-1 rounded-full bg-background/80 p-0.5 hover:bg-background"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
