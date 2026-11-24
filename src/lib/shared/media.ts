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
