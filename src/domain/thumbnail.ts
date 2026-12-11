/** Short edge of a stored ad thumbnail, in pixels. */
export const THUMBNAIL_TARGET_EDGE = 320;

/** Hard cap for one stored thumbnail, measured on the data URL string. */
export const THUMBNAIL_MAX_CHARS = 60_000;

/** Quality steps tried, largest first, until the data URL fits the cap. */
export const THUMBNAIL_QUALITY_STEPS = [0.8, 0.65, 0.5, 0.4, 0.3];

export interface ThumbnailSize {
  width: number;
  height: number;
}

/** Scales an image so its short edge is `edge`, keeping the aspect ratio. */
export function thumbnailSize(width: number, height: number, edge = THUMBNAIL_TARGET_EDGE): ThumbnailSize {
  const safeWidth = Math.max(1, Math.round(width || 0));
  const safeHeight = Math.max(1, Math.round(height || 0));
  const shortEdge = Math.min(safeWidth, safeHeight);
  if (shortEdge <= edge) return { width: safeWidth, height: safeHeight };
  const scale = edge / shortEdge;
  return { width: Math.max(1, Math.round(safeWidth * scale)), height: Math.max(1, Math.round(safeHeight * scale)) };
}

export function isDataUrl(value: string): boolean {
  return /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(value);
}

/** A thumbnail can be stored only if it is a real image data URL inside the cap. */
export function isStorableThumbnail(value: string, cap = THUMBNAIL_MAX_CHARS): boolean {
  return isDataUrl(value) && value.length <= cap;
}

export interface ThumbnailResult {
  /** The storable data URL, or an empty string when the image could not be kept. */
  thumbnail: string;
  /** Why the image was not kept, so the record can show a placeholder with a reason. */
  error?: string;
}

export function refuseThumbnail(reason: string): ThumbnailResult {
  return { thumbnail: '', error: reason };
}

/**
 * Browser-only: downscale a picked file to a data URL that fits the cap.
 * Every failure returns a reason instead of throwing, so the caller can keep the ad link.
 */
export async function downscaleToThumbnail(file: File, edge = THUMBNAIL_TARGET_EDGE, cap = THUMBNAIL_MAX_CHARS): Promise<ThumbnailResult> {
  if (!file.type.startsWith('image/')) return refuseThumbnail('Not an image file');
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const size = thumbnailSize(bitmap.width, bitmap.height, edge);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return refuseThumbnail('This browser could not draw the image');
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    for (const quality of THUMBNAIL_QUALITY_STEPS) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (isStorableThumbnail(dataUrl, cap)) return { thumbnail: dataUrl };
    }
    return refuseThumbnail('The image is still too large after downscaling');
  } catch {
    return refuseThumbnail('The image could not be read');
  } finally {
    bitmap?.close?.();
  }
}
