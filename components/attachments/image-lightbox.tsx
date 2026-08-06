"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type LightboxImage = { id: string; href: string; alt: string };

type ImageLightboxProps = {
  images: LightboxImage[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
};

// SPEC.md's P6.5 polish item: "lightbox with keyboard nav for image
// thumbnails." A plain fixed overlay matching this repo's existing modal
// idiom (item-detail-panel.tsx, quick-add-item-dialog.tsx) — no dialog
// library in the stack, so nothing to reuse but the Escape-close pattern.
export function ImageLightbox({ images, index, onIndexChange, onClose }: ImageLightboxProps) {
  const image = images[index];

  // The lightbox can be nested inside item-detail-panel.tsx (also an Escape-
  // to-close document listener) and board-view.tsx's global shortcut set
  // (also digit/j/k document listeners). Capture phase + stopPropagation
  // ensures this handler runs first and the underlying panel/board never
  // sees these keys while the lightbox is open, regardless of mount order.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      } else if (event.key === "ArrowRight") {
        event.stopPropagation();
        onIndexChange((index + 1) % images.length);
      } else if (event.key === "ArrowLeft") {
        event.stopPropagation();
        onIndexChange((index - 1 + images.length) % images.length);
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [index, images.length, onIndexChange, onClose]);

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-label="Image preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8"
      onClick={onClose}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-4 right-4 text-white hover:bg-white/10 hover:text-white"
        onClick={onClose}
        aria-label="Close preview"
      >
        <X className="size-5" />
      </Button>

      {images.length > 1 && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute left-4 text-white hover:bg-white/10 hover:text-white"
          onClick={(event) => {
            event.stopPropagation();
            onIndexChange((index - 1 + images.length) % images.length);
          }}
          aria-label="Previous image"
        >
          <ChevronLeft className="size-6" />
        </Button>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element -- redirects to a private, presigned object URL; next/image can't proxy that */}
      <img
        src={image.href}
        alt={image.alt}
        className="max-h-full max-w-full rounded-lg object-contain"
        onClick={(event) => event.stopPropagation()}
      />

      {images.length > 1 && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-4 text-white hover:bg-white/10 hover:text-white"
          onClick={(event) => {
            event.stopPropagation();
            onIndexChange((index + 1) % images.length);
          }}
          aria-label="Next image"
        >
          <ChevronRight className="size-6" />
        </Button>
      )}

      {images.length > 1 && (
        <p className="absolute bottom-4 text-sm text-white/80">
          {index + 1} / {images.length}
        </p>
      )}
    </div>
  );
}
