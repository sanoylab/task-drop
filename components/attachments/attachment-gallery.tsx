"use client";

import { useState } from "react";
import { AttachmentView } from "@/components/client/attachment-view";
import { ImageLightbox } from "./image-lightbox";

type GalleryAttachment = {
  id: string;
  kind: "image" | "audio" | "file";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  transcriptStatus: string;
  transcriptText: string | null;
};

// Groups a list of attachments (an item's own submission, or one comment's
// attachments) into a single lightbox gallery — arrow-key nav only makes
// sense scoped to whichever images were rendered together, not every image
// on the page.
export function AttachmentGallery({ attachments }: { attachments: GalleryAttachment[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const images = attachments.filter((attachment) => attachment.kind === "image");

  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((attachment) => (
        <AttachmentView
          key={attachment.id}
          attachment={attachment}
          onOpenImage={
            attachment.kind === "image"
              ? () => setOpenIndex(images.findIndex((image) => image.id === attachment.id))
              : undefined
          }
        />
      ))}
      {openIndex !== null && (
        <ImageLightbox
          images={images.map((image) => ({
            id: image.id,
            href: `/api/attachments/${image.id}/download`,
            alt: image.fileName,
          }))}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </div>
  );
}
