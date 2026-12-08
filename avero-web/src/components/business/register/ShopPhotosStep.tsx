"use client";

import { useId, useState, type ChangeEvent, type DragEvent } from "react";
import {
  MAX_SHOP_PHOTOS,
  MIN_SHOP_PHOTOS,
  PHOTO_SLOT_LABELS,
  compressShopPhoto,
} from "@/lib/photoCompression";

type ShopPhotosStepProps = {
  photos: string[];
  error?: string;
  demoMode?: boolean;
  onChangePhotos: (photos: string[]) => void;
};

export function ShopPhotosStep({
  photos,
  error,
  demoMode = false,
  onChangePhotos,
}: ShopPhotosStepProps) {
  const galleryInputId = useId();
  const cameraInputId = useId();

  const [isDragging, setIsDragging] = useState(false);
  const [compressingCount, setCompressingCount] = useState(0);
  const [uploadError, setUploadError] = useState("");

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError("");

    const remainingSlots = MAX_SHOP_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setUploadError(`You can upload up to ${MAX_SHOP_PHOTOS} photos maximum.`);
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setUploadError(
        `Only ${remainingSlots} more photo${remainingSlots === 1 ? "" : "s"} allowed (max ${MAX_SHOP_PHOTOS}).`
      );
    }

    setCompressingCount(files.length);
    const nextCompressed: string[] = [];

    for (const file of files) {
      try {
        const dataUrl = await compressShopPhoto(file);
        nextCompressed.push(dataUrl);
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? err.message
            : "Failed to process selected photo."
        );
      }
    }

    setCompressingCount(0);
    if (nextCompressed.length > 0) {
      onChangePhotos([...photos, ...nextCompressed].slice(0, MAX_SHOP_PHOTOS));
    }
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    void processFiles(e.target.files);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    void processFiles(e.dataTransfer.files);
  }

  function handleRemovePhoto(index: number) {
    setUploadError("");
    onChangePhotos(photos.filter((_, idx) => idx !== index));
  }

  return (
    <section className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber/20 text-teal-navy">
            <svg
              viewBox="0 0 24 24"
              className="size-5 stroke-current fill-none stroke-2 stroke-linecap-round stroke-linejoin-round"
              aria-hidden="true"
            >
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-teal-navy">
              Shop Photos *
            </h2>
            <p className="text-xs text-muted-foreground">
              Upload 3 to 6 photos (JPG, PNG, WEBP, up to 5 MB each). The first photo becomes your listing cover.
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            photos.length >= MIN_SHOP_PHOTOS
              ? "bg-teal-navy text-primary-foreground"
              : "bg-amber/25 text-teal-navy"
          }`}
        >
          {photos.length} / {MAX_SHOP_PHOTOS} photos
        </span>
      </div>

      {/* Helper Tip */}
      <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-teal-navy/15 bg-teal-navy/5 px-4 py-3 text-xs font-medium text-teal-navy">
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0 stroke-current fill-none stroke-2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
        <span>Clear photos of your actual shop help get you verified faster.</span>
      </div>

      {/* Suggested Slots */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {PHOTO_SLOT_LABELS.slice(0, 3).map((label, idx) => {
          const filled = Boolean(photos[idx]);
          return (
            <div
              key={label}
              className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs ${
                filled
                  ? "border-teal-navy/30 bg-teal-navy/5 text-teal-navy font-semibold"
                  : "border-border/70 bg-cream/60 text-muted-foreground"
              }`}
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  filled
                    ? "bg-teal-navy text-primary-foreground"
                    : "bg-border text-foreground"
                }`}
              >
                {filled ? "✓" : idx + 1}
              </span>
              <span className="truncate">{label}</span>
            </div>
          );
        })}
      </div>

      {/* Drag & Drop + Upload Buttons */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-cream/50"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-8 stroke-teal-navy/60 fill-none stroke-[1.75]"
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
        <p className="mt-2 text-xs font-semibold text-teal-navy">
          Drag and drop shop photos here, or choose from your device
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Automatically compressed to crisp JPEG (max 1000px wide)
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <label
            htmlFor={galleryInputId}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-teal-navy px-4 py-2 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 cursor-pointer"
          >
            <span>Upload Photos</span>
            <input
              id={galleryInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={photos.length >= MAX_SHOP_PHOTOS}
              onChange={handleInputChange}
              className="sr-only"
            />
          </label>

          <label
            htmlFor={cameraInputId}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-terracotta/40 bg-card px-4 py-2 text-xs font-semibold text-terracotta transition-colors hover:bg-terracotta/10 cursor-pointer"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5 stroke-current fill-none stroke-2"
              aria-hidden="true"
            >
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
            <span>Take Photo</span>
            <input
              id={cameraInputId}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={photos.length >= MAX_SHOP_PHOTOS}
              onChange={handleInputChange}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {uploadError && (
        <p role="alert" className="pt-2 text-xs font-medium text-destructive">
          {uploadError}
        </p>
      )}
      {error && (
        <p
          role={demoMode ? undefined : "alert"}
          className={`pt-2 text-xs font-medium ${
            demoMode
              ? "rounded-xl border border-amber/60 bg-amber/15 px-3 py-2 text-teal-navy"
              : "text-destructive"
          }`}
        >
          {demoMode ? `Required in live mode: ${error}` : error}
        </p>
      )}

      {/* Thumbnails + Loading Skeletons */}
      {(photos.length > 0 || compressingCount > 0) && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((src, idx) => (
            <div
              key={`${idx}-${src.slice(0, 32)}`}
              className="group relative overflow-hidden rounded-2xl border border-border/80 bg-cream shadow-2xs"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-secondary/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={PHOTO_SLOT_LABELS[idx] || `Shop photo ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2 bg-card px-2.5 py-2">
                <span className="truncate text-[10px] font-semibold text-teal-navy">
                  {idx === 0
                    ? "Cover • Storefront"
                    : PHOTO_SLOT_LABELS[idx] || `Photo ${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(idx)}
                  aria-label={`Remove photo ${idx + 1}`}
                  className="rounded-full border border-destructive/30 px-2 py-0.5 text-[10px] font-semibold text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          {Array.from({ length: compressingCount }).map((_, idx) => (
            <div
              key={`skeleton-${idx}`}
              aria-label="Compressing photo"
              className="flex aspect-[4/3] animate-pulse flex-col items-center justify-center rounded-2xl border border-border bg-secondary/50 text-xs font-medium text-muted-foreground"
            >
              Compressing…
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
