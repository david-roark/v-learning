import { invokeCmd } from "./tauri";
import type { TtsSettings } from "./types";

export type AudioSpeed = 0.8 | 1.0 | 1.2;

let cachedTtsSettings: TtsSettings | null = null;

export const ttsApi = {
  getSettings: async () => {
    const s = await invokeCmd<TtsSettings>("get_tts_settings");
    cachedTtsSettings = s;
    return s;
  },
  saveSettings: async (settings: TtsSettings) => {
    await invokeCmd<void>("save_tts_settings", { settings });
    cachedTtsSettings = settings;
  },
  previewProvider: (provider: string, voice: string, text: string) =>
    invokeCmd<number[]>("preview_tts_provider", { provider, voice, text }),
  speakSystem: (text: string, speed: AudioSpeed = 1.0) =>
    invokeCmd<void>("speak_system_tts", { text, speed }),
};

function speakBrowserTts(text: string, speed: AudioSpeed = 1.0): boolean {
  if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  if (window.speechSynthesis.getVoices().length === 0) return false;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-US";
  utter.rate = speed;
  window.speechSynthesis.speak(utter);
  return true;
}

export async function speakSystemTts(text: string, speed: AudioSpeed = 1.0): Promise<void> {
  const target = text.trim();
  if (!target) return;
  if (speakBrowserTts(target, speed)) return;
  await ttsApi.speakSystem(target, speed);
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

function stopActiveAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function audioMimeFromFilename(filename?: string | null): string {
  const ext = filename?.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "webm":
      return "audio/webm";
    case "ogg":
      return "audio/ogg";
    case "m4a":
      return "audio/mp4";
    case "wav":
      return "audio/wav";
    default:
      return "audio/mpeg";
  }
}

export async function playAudioBytes(
  bytes: number[] | Uint8Array,
  speed: AudioSpeed = 1.0,
  mimeType = "audio/mpeg",
): Promise<void> {
  stopActiveAudio();
  const payload = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
  const blob = new Blob([payload], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.playbackRate = speed;
  activeAudio = audio;
  activeAudioUrl = url;

  const cleanup = () => {
    if (activeAudio === audio) activeAudio = null;
    if (activeAudioUrl === url) activeAudioUrl = null;
    URL.revokeObjectURL(url);
  };
  audio.onended = cleanup;
  audio.onerror = cleanup;

  try {
    await audio.play();
  } catch (err) {
    cleanup();
    throw err;
  }
}

export function speakWithTts(text: string, speed: AudioSpeed = 1.0): void {
  if (!text.trim()) return;
  void playWordAudio(text, undefined, speed);
}

export async function playWordAudio(
  word: string,
  fallbackText?: string,
  speed: AudioSpeed = 1.0,
  audioPath?: string | null,
): Promise<void> {
  const localFile = audioPath?.trim();
  if (localFile) {
    try {
      const bytes = await invokeCmd<number[]>("read_media_bytes", { filename: localFile });
      await playAudioBytes(bytes, speed, audioMimeFromFilename(localFile));
      return;
    } catch {
      // Fall through to TTS if local media file is missing or unreadable
    }
  }

  const target = word.trim();
  if (!target) return;

  const settings = cachedTtsSettings ?? (await ttsApi.getSettings().catch(() => null));
  const systemFirst = settings?.fallbackOrder?.[0] === "system_tts";

  if (systemFirst) {
    try {
      await speakSystemTts(fallbackText ?? target, speed);
      return;
    } catch {
      // Fall through to online TTS if OS TTS is unavailable
    }
  }

  try {
    const bytes = await invokeCmd<number[]>("fetch_audio", { word: target });
    await playAudioBytes(bytes, speed);
  } catch {
    await speakSystemTts(fallbackText ?? target, speed).catch(() => {});
  }
}

/**
 * Fetches the raw audio Blob for a sample word/sentence so acoustic analysis (DTW/Pitch/MFCC)
 * can compare Sample (A) directly against the user's recording (B).
 * Returns null when only OS/browser speech synthesis is available.
 */
export async function fetchSampleAudioBlob(
  word: string,
  audioPath?: string | null,
): Promise<Blob | null> {
  const localFile = audioPath?.trim();
  if (localFile) {
    try {
      const bytes = await invokeCmd<number[]>("read_media_bytes", { filename: localFile });
      if (bytes.length > 0) {
        return new Blob([new Uint8Array(bytes)], { type: audioMimeFromFilename(localFile) });
      }
    } catch {
      // Fall through to TTS cache/download
    }
  }

  const target = word.trim();
  if (!target) return null;

  try {
    const bytes = await invokeCmd<number[]>("fetch_audio", { word: target });
    if (bytes.length > 0) {
      return new Blob([new Uint8Array(bytes)], { type: "audio/mpeg" });
    }
  } catch {
    // Offline without cached audio
  }
  return null;
}

/**
 * Optimizes an uploaded audio file for offline storage:
 * - Compact formats (<= 150 KB and not WAV) are kept as-is.
 * - Uncompressed WAV or large audio files are downmixed to mono and re-encoded at 32 kbps Opus/WebM.
 */
export async function optimizeAudioBlob(
  blob: Blob,
  originalExt: string,
): Promise<{ bytes: Uint8Array; ext: string }> {
  const cleanExt = originalExt.trim().replace(/^\./, "").toLowerCase() || "mp3";
  if (cleanExt !== "wav" && blob.size <= 150 * 1024) {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: cleanExt };
  }

  if (
    typeof AudioContext === "undefined" ||
    typeof MediaRecorder === "undefined" ||
    !MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
  ) {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: cleanExt };
  }

  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const dest = ctx.createMediaStreamDestination();
    dest.channelCount = 1;

    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(dest);

    const recorder = new MediaRecorder(dest.stream, {
      mimeType: "audio/webm;codecs=opus",
      audioBitsPerSecond: 32_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const recorded = await new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "audio/webm" }));
      recorder.onerror = () => reject(new Error("Audio compression failed"));
      recorder.start();
      src.onended = () => {
        if (recorder.state === "recording") recorder.stop();
      };
      src.start(0);
    });

    const compressed = new Uint8Array(await recorded.arrayBuffer());
    if (compressed.byteLength > 0 && compressed.byteLength < blob.size) {
      return { bytes: compressed, ext: "webm" };
    }
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: cleanExt };
  } catch {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: cleanExt };
  } finally {
    await ctx.close().catch(() => {});
  }
}
