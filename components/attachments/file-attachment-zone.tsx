"use client";

import { AlertCircle, Paperclip, X } from "lucide-react";
import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type AttachmentRecord, UploadError, uploadAttachment } from "@/lib/uploads/client";
import { FileAttachmentCard } from "./file-attachment-card";
import { ProgressRing } from "./progress-ring";

type PendingFile = {
  localId: string;
  fileName: string;
  progress: number;
  status: "uploading" | "done" | "error";
  attachment?: AttachmentRecord;
  error?: string;
};

type FileAttachmentZoneProps = {
  projectId: string;
  onAttached?: (attachment: AttachmentRecord) => void;
  onRemoved?: (attachmentId: string) => void;
  className?: string;
};

let localIdCounter = 0;
function nextLocalId(): string {
  localIdCounter += 1;
  return `pending-file-${localIdCounter}`;
}

// SPEC.md's generic "file attachments" path — anything that isn't an image
// (paste-capture-zone.tsx) or a voice memo (voice-recorder.tsx). No paste
// handler here: clipboard paste is images-only per SPEC.md's "Clipboard
// paste for images."
export function FileAttachmentZone({ projectId, onAttached, onRemoved, className }: FileAttachmentZoneProps) {
  const [items, setItems] = useState<PendingFile[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      for (const file of Array.from(files)) {
        const localId = nextLocalId();
        setItems((prev) => [...prev, { localId, fileName: file.name, progress: 0, status: "uploading" }]);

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

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
    },
    [addFiles],
  );

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      if (event.target.files) addFiles(event.target.files);
      event.target.value = "";
    },
    [addFiles],
  );

  const removeItem = useCallback(
    (localId: string) => {
      setItems((prev) => {
        const item = prev.find((entry) => entry.localId === localId);
        if (item?.attachment) onRemoved?.(item.attachment.id);
        return prev.filter((entry) => entry.localId !== localId);
      });
    },
    [onRemoved],
  );

  return (
    <div onDrop={handleDrop} onDragOver={(event) => event.preventDefault()} className={cn("space-y-2", className)}>
      <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
        <Paperclip /> Attach a file
      </Button>
      <input ref={inputRef} type="file" multiple className="sr-only" aria-label="Attach a file" onChange={handleChange} />

      {items.length > 0 && (
        <ul className="space-y-2" aria-label="Attached files">
          {items.map((item) => (
            <li key={item.localId} className="flex items-center gap-2">
              {item.status === "done" && item.attachment ? (
                <FileAttachmentCard
                  fileName={item.attachment.fileName}
                  contentType={item.attachment.contentType}
                  sizeBytes={item.attachment.sizeBytes}
                  downloadHref={`/api/attachments/${item.attachment.id}/download`}
                  className="flex-1"
                />
              ) : (
                <div className="flex flex-1 items-center gap-3 rounded-lg border border-border p-2 text-sm">
                  {item.status === "uploading" && <ProgressRing progress={item.progress} size={20} />}
                  {item.status === "error" && <AlertCircle className="size-4 shrink-0 text-destructive" />}
                  <span className="min-w-0 flex-1 truncate">{item.fileName}</span>
                  {item.status === "error" && <span className="shrink-0 text-xs text-destructive">{item.error}</span>}
                </div>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => removeItem(item.localId)}
                aria-label={`Remove ${item.fileName}`}
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
