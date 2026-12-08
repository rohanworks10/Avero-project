// Data URLs in localStorage/sessionStorage are for demo only;
// production should upload photos directly to cloud object storage (e.g. Supabase Storage or S3).

export const MIN_SHOP_PHOTOS = 3;
export const MAX_SHOP_PHOTOS = 6;
export const MAX_RAW_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const TARGET_PHOTO_MAX_WIDTH = 1000;
export const TARGET_PHOTO_QUALITY = 0.7;

export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export const PHOTO_SLOT_LABELS = [
  "Storefront with signboard",
  "Shop interior",
  "Products / menu",
  "Additional shop angle",
  "Team / counter",
  "Additional product view",
] as const;

export function validatePhotoFile(file: File): string | null {
  const mime = (file.type || "").toLowerCase();
  const isImageExt = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (
    !ALLOWED_PHOTO_MIME_TYPES.includes(
      mime as (typeof ALLOWED_PHOTO_MIME_TYPES)[number]
    ) &&
    !(mime.startsWith("image/") && isImageExt)
  ) {
    return `"${file.name}" is not a supported format. Upload JPG, PNG, or WEBP images.`;
  }

  if (file.size > MAX_RAW_PHOTO_BYTES) {
    return `"${file.name}" exceeds 5 MB. Please choose a smaller photo.`;
  }

  return null;
}

/**
 * Compresses an uploaded image client-side via <canvas> to at most 1000px wide
 * JPEG at ~0.7 quality and returns a compact data URL string.
 */
export async function compressShopPhoto(file: File): Promise<string> {
  const validationError = validatePhotoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read photo file."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read photo file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error(`Could not decode "${file.name}". Please use JPG, PNG, or WEBP.`));
    image.src = rawDataUrl;
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error("Invalid image dimensions.");
  }

  const scale = width > TARGET_PHOTO_MAX_WIDTH ? TARGET_PHOTO_MAX_WIDTH / width : 1;
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return rawDataUrl;
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL("image/jpeg", TARGET_PHOTO_QUALITY);
}
