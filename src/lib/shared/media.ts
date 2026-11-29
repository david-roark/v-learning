import { invokeCmd } from "./tauri";

const MAX_CACHE_ENTRIES = 60;
const imageCache = new Map<string, string>();

/**
 * Loads an offline note image from `<app_data_dir>/media/` as a base64 data URL.
 * Returns null if the filename is empty or the file cannot be read.
 */
export async function loadNoteImage(imagePath?: string | null): Promise<string | null> {
  const filename = imagePath?.trim();
  if (!filename) return null;

  const cached = imageCache.get(filename);
  if (cached) return cached;

  try {
    const dataUrl = await invokeCmd<string>("read_media_data_url", { filename });
    if (imageCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = imageCache.keys().next().value;
      if (oldestKey) imageCache.delete(oldestKey);
    }
    imageCache.set(filename, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Saves an offline media file (image or audio) into `<app_data_dir>/media/`
 * and returns the generated filename.
 */
export async function saveNoteMedia(ext: string, bytes: Uint8Array): Promise<string> {
  return invokeCmd<string>("save_note_media", { ext, bytes: Array.from(bytes) });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), mime, quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read image preview"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resizes an image keeping aspect ratio (longest edge <= maxDim) and compresses it
 * to WebP (or JPEG fallback) to minimize offline storage size.
 */
export async function compressAndResizeImage(
  file: Blob,
  maxDim = 800,
  quality = 0.8,
): Promise<{
  bytes: Uint8Array;
  ext: string;
  previewUrl: string;
  originalBytes: number;
  width: number;
  height: number;
}> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.drawImage(bitmap, 0, 0, width, height);

    let blob = await canvasToBlob(canvas, "image/webp", quality);
    let ext = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
      ext = "jpg";
    }
    if (!blob) throw new Error("Failed to encode image");

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const previewUrl = await blobToDataUrl(blob);
    return { bytes, ext, previewUrl, originalBytes: file.size, width, height };
  } finally {
    bitmap.close();
  }
}
