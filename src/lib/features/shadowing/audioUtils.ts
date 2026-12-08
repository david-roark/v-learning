export interface VadConfig {
  speechThreshold?: number;
  onsetConfirmMs?: number;
  silenceStopMs?: number;
  noSpeechTimeoutMs?: number;
  minRecordMs?: number;
}

export interface VadState {
  startedAt: number;
  speechDetected: boolean;
  onsetStartAt: number | null;
  lastSpeechAt: number | null;
  noiseFloor: number;
  sampleCount: number;
}

export interface VadStepResult {
  speechDetected: boolean;
  speakingNow: boolean;
  silenceProgress: number;
  shouldStop: boolean;
  reason: "silence" | "no_speech" | null;
}

/**
 * Compute normalized RMS amplitude [0..1] from 8-bit unsigned time-domain samples (centered at 128).
 */
export function computeTimeDomainRms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const centered = ((samples[i] ?? 128) - 128) / 128;
    sumSq += centered * centered;
  }
  return Math.sqrt(sumSq / samples.length);
}

export function createVadState(now: number): VadState {
  return {
    startedAt: now,
    speechDetected: false,
    onsetStartAt: null,
    lastSpeechAt: null,
    noiseFloor: 0.01,
    sampleCount: 0,
  };
}

/**
 * Advance Voice Activity Detection state with the current RMS level and timestamp.
 */
export function stepVadState(
  state: VadState,
  rms: number,
  now: number,
  config: VadConfig = {},
): VadStepResult {
  const baseThreshold = config.speechThreshold ?? 0.026;
  const onsetConfirmMs = config.onsetConfirmMs ?? 120;
  const silenceStopMs = config.silenceStopMs ?? 1100;
  const noSpeechTimeoutMs = config.noSpeechTimeoutMs ?? 6500;
  const minRecordMs = config.minRecordMs ?? 700;

  state.sampleCount += 1;
  // Calibrate ambient noise floor during the first ~250ms before speech starts
  if (!state.speechDetected && now - state.startedAt < 250) {
    state.noiseFloor = state.sampleCount === 1 ? rms : state.noiseFloor * 0.75 + rms * 0.25;
  }

  const threshold = Math.max(baseThreshold, Math.min(0.08, state.noiseFloor * 2.2));
  const speakingNow = rms >= threshold;

  if (speakingNow) {
    if (!state.speechDetected) {
      if (state.onsetStartAt === null) {
        state.onsetStartAt = now;
      } else if (now - state.onsetStartAt >= onsetConfirmMs) {
        state.speechDetected = true;
      }
    }
    if (state.speechDetected) {
      state.lastSpeechAt = now;
    }
  } else if (!state.speechDetected) {
    state.onsetStartAt = null;
  }

  const elapsed = now - state.startedAt;
  if (state.speechDetected && state.lastSpeechAt !== null) {
    const silenceMs = now - state.lastSpeechAt;
    const silenceProgress = Math.min(1, Math.max(0, silenceMs / silenceStopMs));
    if (!speakingNow && silenceMs >= silenceStopMs && elapsed >= minRecordMs) {
      return {
        speechDetected: true,
        speakingNow: false,
        silenceProgress: 1,
        shouldStop: true,
        reason: "silence",
      };
    }
    return {
      speechDetected: true,
      speakingNow,
      silenceProgress: speakingNow ? 0 : silenceProgress,
      shouldStop: false,
      reason: null,
    };
  }

  if (!state.speechDetected && elapsed >= noSpeechTimeoutMs) {
    return {
      speechDetected: false,
      speakingNow: false,
      silenceProgress: 0,
      shouldStop: true,
      reason: "no_speech",
    };
  }

  return {
    speechDetected: state.speechDetected,
    speakingNow,
    silenceProgress: 0,
    shouldStop: false,
    reason: null,
  };
}

export interface PaceMetrics {
  wordCount: number;
  wpm: number;
  sampleSec: number;
  recordedSec: number;
  diffPct: number;
  rating: "good" | "fast" | "slow";
}

/**
 * Count spoken words in an English sample sentence.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Estimate speech duration in milliseconds from text length and playback speed.
 * Assumes ~150 WPM (400 ms/word) plus a 450 ms onset/tail buffer.
 */
export function estimateSpeechDurationMs(text: string, speed = 1): number {
  const words = countWords(text);
  const safeSpeed = speed > 0 ? speed : 1;
  if (words === 0) {
    return Math.round(1800 / safeSpeed);
  }
  const baseMs = Math.max(950, words * 400 + 450);
  return Math.max(800, Math.min(18000, Math.round(baseMs / safeSpeed)));
}

/**
 * Compare user's recorded duration & speaking rate against the sample.
 */
export function computePaceMetrics(
  sampleText: string,
  sampleDurationMs: number,
  recordedDurationSec: number,
): PaceMetrics | null {
  if (!Number.isFinite(recordedDurationSec) || recordedDurationSec <= 0.1) {
    return null;
  }
  const wordCount = countWords(sampleText);
  const sampleSec = Math.max(0.5, sampleDurationMs / 1000);
  const recordedSec = Math.max(0.2, recordedDurationSec);
  const wpm = wordCount > 0 ? Math.round((wordCount / recordedSec) * 60) : 0;
  const diffPct = Math.round(((recordedSec - sampleSec) / sampleSec) * 100);
  let rating: PaceMetrics["rating"] = "good";
  if (diffPct < -22) {
    rating = "fast";
  } else if (diffPct > 25) {
    rating = "slow";
  }
  return {
    wordCount,
    wpm,
    sampleSec: Number(sampleSec.toFixed(1)),
    recordedSec: Number(recordedSec.toFixed(1)),
    diffPct,
    rating,
  };
}

/**
 * Decode an audio Blob into normalized peak bars [0.12..1.0] for waveform rendering.
 * Falls back to a flat-ish neutral pattern if Web Audio decoding is unavailable.
 */
export async function extractWaveformPeaks(
  blob: Blob,
  barCount = 48,
): Promise<{ peaks: number[]; durationSec: number }> {
  const fallbackPeaks = Array.from({ length: barCount }, (_, i) =>
    Number((0.25 + (Math.sin(i * 0.7) + 1) * 0.15).toFixed(2)),
  );
  if (typeof AudioContext === "undefined") {
    return { peaks: fallbackPeaks, durationSec: 0 };
  }

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    ctx = new AudioContext();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const rawPeaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let sumSq = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        const s = channelData[j] ?? 0;
        sumSq += s * s;
        count += 1;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      rawPeaks.push(rms);
      if (rms > maxPeak) maxPeak = rms;
    }

    const peaks = rawPeaks.map((val) => {
      const norm = val / maxPeak;
      return Number(Math.max(0.12, Math.min(1, norm)).toFixed(2));
    });

    return {
      peaks,
      durationSec: Number.isFinite(audioBuffer.duration) ? audioBuffer.duration : 0,
    };
  } catch {
    return { peaks: fallbackPeaks, durationSec: 0 };
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}
