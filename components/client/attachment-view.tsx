import { FileAttachmentCard } from "@/components/attachments/file-attachment-card";

type AttachmentViewProps = {
  attachment: {
    id: string;
    kind: "image" | "audio" | "file";
    fileName: string;
    contentType: string;
    sizeBytes: number;
    transcriptStatus: string;
    transcriptText: string | null;
  };
  // Set by AttachmentGallery for image attachments so a click opens the
  // in-app lightbox instead of the browser's own new-tab image view (P6.5).
  // Left undefined for a lone AttachmentView with no sibling gallery.
  onOpenImage?: () => void;
};

// Read-only rendering of an already-uploaded attachment (item detail /
// comment thread, P4.6) — distinct from the Phase 3 capture components,
// which only ever render an in-progress upload's local blob preview.
// downloadHref is the P3.4 route: a 307 to a fresh presigned GET, so <img>/
// <audio> transparently follow it to the real (private) object bytes.
export function AttachmentView({ attachment, onOpenImage }: AttachmentViewProps) {
  const downloadHref = `/api/attachments/${attachment.id}/download`;

  if (attachment.kind === "image") {
    const thumbnail = (
      // eslint-disable-next-line @next/next/no-img-element -- redirects to a private, presigned object URL; next/image can't proxy that
      <img
        src={downloadHref}
        alt={attachment.fileName}
        className="size-24 rounded-lg border border-border object-cover"
      />
    );

    if (onOpenImage) {
      return (
        <button type="button" onClick={onOpenImage} className="block" aria-label={`View ${attachment.fileName}`}>
          {thumbnail}
        </button>
      );
    }

    return (
      <a href={downloadHref} target="_blank" rel="noreferrer" className="block">
        {thumbnail}
      </a>
    );
  }

  if (attachment.kind === "audio") {
    return (
      <div className="w-full max-w-xs space-y-2">
        <audio controls src={downloadHref} className="h-8 w-full" />
        {attachment.transcriptStatus === "done" && attachment.transcriptText && (
          <details className="rounded-lg border border-border p-2 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Transcript</summary>
            <p className="mt-2 whitespace-pre-wrap">{attachment.transcriptText}</p>
          </details>
        )}
      </div>
    );
  }

  return (
    <FileAttachmentCard
      fileName={attachment.fileName}
      contentType={attachment.contentType}
      sizeBytes={attachment.sizeBytes}
      downloadHref={downloadHref}
    />
  );
}
