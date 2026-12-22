/**
 * Offline Acoustic & Prosody Analysis Engine for Shadowing
 * Algorithms:
 *  - Silence trimming via RMS energy
 *  - YIN pitch (F0) estimation with parabolic interpolation & semitone normalization
 *  - 12-dim MFCC via 512-pt Radix-2 FFT + 26-band triangular Mel filterbank + DCT-II
 *  - Band-constrained Dynamic Time Warping (DTW) alignment
 *  - 3-axis scoring (Pitch/Intonation, Timing/Rhythm, Timbre/Pronunciation) + actionable tips
 */

export const TARGET_SAMPLE_RATE = 16000;
const MIN_F0_HZ = 65;
const MAX_F0_HZ = 450;
const NUM_MEL_FILTERS = 26;
const NUM_MFCC = 12;
const CURVE_POINTS = 48;

export interface AcousticFrame {
  rms: number;
  energyNorm: number;
  pitchHz: number | null;
  pitchSemitone: number | null;
  mfcc: number[];
}

export type ProsodyTipCode =
  | "great_match"
  | "end_rising_missing"
  | "end_falling_missing"
  | "pitch_too_flat"
  | "pace_too_fast"
  | "pace_too_slow"
  | "timing_uneven"
  | "timbre_segment_off";

export interface ProsodyTip {
  code: ProsodyTipCode;
  positionPct?: number;
}

export interface MismatchRegion {
  startRatio: number;
  endRatio: number;
  kind: "pitch" | "timbre";
}

export interface ProsodyComparison {
  overallScore: number;
  pitchScore: number;
  timingScore: number;
  timbreScore: number;
  sampleDurationSec: number;
  userDurationSec: number;
  sampleMedianHz: number | null;
  userMedianHz: number | null;
  samplePitchCurve: Array<number | null>;
  userPitchCurve: Array<number | null>;
  sampleEnergyCurve: number[];
  userEnergyCurve: number[];
  mismatchRegions: MismatchRegion[];
  tips: ProsodyTip[];
}

export interface SoloPitchSummary {
  durationSec: number;
  medianHz: number | null;
  rangeSemitones: number;
  pitchCurve: Array<number | null>;
  endingDirection: "rising" | "falling" | "flat";
}

/**
 * Linearly resample mono PCM samples to targetRate.
 */
export function downsampleMono(
  samples: Float32Array,
  fromRate: number,
  toRate = TARGET_SAMPLE_RATE,
): Float32Array {
  if (samples.length === 0 || fromRate <= 0 || toRate <= 0) {
    return new Float32Array(0);
  }
  if (Math.abs(fromRate - toRate) < 1) {
    return samples;
  }
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(samples.length - 1, idx + 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Trim leading & trailing silence based on RMS energy relative to peak frame RMS.
 */
export function trimSilence(samples: Float32Array, sampleRate: number): Float32Array {
  const win = Math.max(64, Math.floor(sampleRate * 0.02));
  if (samples.length < win * 3) return samples;

  const numWin = Math.floor(samples.length / win);
  const rmsArr = new Float32Array(numWin);
  let peak = 0;
  for (let w = 0; w < numWin; w++) {
    let sum = 0;
    const start = w * win;
    for (let j = 0; j < win; j++) {
      const s = samples[start + j];
      sum += s * s;
    }
    const r = Math.sqrt(sum / win);
    rmsArr[w] = r;
    if (r > peak) peak = r;
  }

  if (peak < 0.005) return samples;
  const threshold = Math.max(0.012, peak * 0.11);

  let first = 0;
  while (first < numWin && rmsArr[first] < threshold) first++;
  let last = numWin - 1;
  while (last > first && rmsArr[last] < threshold) last--;

  if (first >= last) return samples;
  // Keep 1 window (~20ms) margin on each side for soft consonants
  const startIdx = Math.max(0, (first - 1) * win);
  const endIdx = Math.min(samples.length, (last + 2) * win);
  return samples.subarray(startIdx, endIdx);
}

/**
 * YIN fundamental frequency (F0) estimator for a single mono frame.
 * Returns null if the frame is unvoiced or too noisy.
 */
export function estimatePitchYin(
  frame: Float32Array,
  sampleRate: number,
  threshold = 0.16,
): number | null {
  const minLag = Math.max(2, Math.floor(sampleRate / MAX_F0_HZ));
  const maxLag = Math.min(Math.floor(frame.length / 2), Math.floor(sampleRate / MIN_F0_HZ));
  if (maxLag <= minLag + 2) return null;

  const windowSize = frame.length - maxLag;
  if (windowSize < 64) return null;

  // 1. Difference function d(tau)
  const diff = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    for (let j = 0; j < windowSize; j++) {
      const delta = frame[j] - frame[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 2. Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // 3. Absolute threshold — find first dip below threshold
  let tauEstimate = -1;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum if reasonable periodicity exists
  if (tauEstimate === -1) {
    let bestTau = minLag;
    let bestVal = cmndf[minLag];
    for (let tau = minLag + 1; tau <= maxLag; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestVal > 0.34) return null;
    tauEstimate = bestTau;
  }

  // 4. Parabolic interpolation around tauEstimate
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxLag) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const freq = sampleRate / betterTau;
  if (!Number.isFinite(freq) || freq < MIN_F0_HZ || freq > MAX_F0_HZ) {
    return null;
  }
  return freq;
}

/**
 * In-place iterative Cooley-Tukey Radix-2 FFT (size must be a power of 2).
 */
function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const u = i + k;
        const v = u + half;
        const tr = wr * re[v] - wi * im[v];
        const ti = wr * im[v] + wi * re[v];
        re[v] = re[u] - tr;
        im[v] = im[u] - ti;
        re[u] += tr;
        im[u] += ti;
        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

function hzToMel(hz: number): number {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel: number): number {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

interface MelFilterbank {
  fftSize: number;
  sampleRate: number;
  filters: Array<{ startBin: number; weights: Float32Array }>;
  hann: Float32Array;
  dct: Float32Array[];
}

const filterbankCache = new Map<string, MelFilterbank>();

function getMelFilterbank(fftSize: number, sampleRate: number): MelFilterbank {
  const key = `${fftSize}:${sampleRate}`;
  const cached = filterbankCache.get(key);
  if (cached) return cached;

  const numBins = fftSize / 2 + 1;
  const lowMel = hzToMel(80);
  const highMel = hzToMel(Math.min(7600, sampleRate / 2));
  const melPoints: number[] = [];
  for (let i = 0; i < NUM_MEL_FILTERS + 2; i++) {
    melPoints.push(lowMel + ((highMel - lowMel) * i) / (NUM_MEL_FILTERS + 1));
  }
  const bins = melPoints.map((m) =>
    Math.min(numBins - 1, Math.floor(((fftSize + 1) * melToHz(m)) / sampleRate)),
  );

  const filters: Array<{ startBin: number; weights: Float32Array }> = [];
  for (let m = 1; m <= NUM_MEL_FILTERS; m++) {
    const left = bins[m - 1];
    const center = bins[m];
    const right = Math.max(center + 1, bins[m + 1]);
    const width = Math.max(1, right - left + 1);
    const weights = new Float32Array(width);
    for (let k = left; k <= right && k < numBins; k++) {
      if (k <= center && center > left) {
        weights[k - left] = (k - left) / (center - left);
      } else if (k > center && right > center) {
        weights[k - left] = (right - k) / (right - center);
      }
    }
    filters.push({ startBin: left, weights });
  }

  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (fftSize - 1));
  }

  // DCT-II basis for coefficients 1..NUM_MFCC (skip c0 energy for volume invariance)
  const dct: Float32Array[] = [];
  for (let c = 1; c <= NUM_MFCC; c++) {
    const row = new Float32Array(NUM_MEL_FILTERS);
    for (let m = 0; m < NUM_MEL_FILTERS; m++) {
      row[m] = Math.cos((Math.PI * c * (m + 0.5)) / NUM_MEL_FILTERS);
    }
    dct.push(row);
  }

  const fb = { fftSize, sampleRate, filters, hann, dct };
  filterbankCache.set(key, fb);
  return fb;
}

function computeMfcc(frame: Float32Array, fb: MelFilterbank): number[] {
  const n = fb.fftSize;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const copyLen = Math.min(frame.length, n);
  // Pre-emphasis filter (0.97) boosts higher speech formants
  for (let i = 0; i < copyLen; i++) {
    const prev = i > 0 ? frame[i - 1] : 0;
    re[i] = (frame[i] - 0.97 * prev) * fb.hann[i];
  }

  fftInPlace(re, im);

  const numBins = n / 2 + 1;
  const power = new Float32Array(numBins);
  for (let k = 0; k < numBins; k++) {
    power[k] = re[k] * re[k] + im[k] * im[k];
  }

  const logMel = new Float32Array(NUM_MEL_FILTERS);
  for (let m = 0; m < NUM_MEL_FILTERS; m++) {
    const { startBin, weights } = fb.filters[m];
    let energy = 0;
    for (let j = 0; j < weights.length; j++) {
      const bin = startBin + j;
      if (bin < numBins) {
        energy += power[bin] * weights[j];
      }
    }
    logMel[m] = Math.log(Math.max(energy, 1e-10));
  }

  const coeffs = new Array<number>(NUM_MFCC);
  for (let c = 0; c < NUM_MFCC; c++) {
    const row = fb.dct[c];
    let sum = 0;
    for (let m = 0; m < NUM_MEL_FILTERS; m++) {
      sum += logMel[m] * row[m];
    }
    coeffs[c] = sum;
  }
  return coeffs;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Extract per-frame acoustic features (RMS energy, YIN pitch, semitone-normalized pitch, 12 MFCCs).
 */
export function extractAcousticFrames(
  rawPcm: Float32Array,
  sampleRate: number,
  maxFrames = 260,
): { frames: AcousticFrame[]; durationSec: number; medianHz: number | null } {
  const resampled = downsampleMono(rawPcm, sampleRate, TARGET_SAMPLE_RATE);
  const trimmed = trimSilence(resampled, TARGET_SAMPLE_RATE);
  const durationSec = trimmed.length / TARGET_SAMPLE_RATE;

  const fftSize = 512;
  const pitchWin = 512;
  if (trimmed.length < fftSize) {
    return { frames: [], durationSec, medianHz: null };
  }

  const defaultHop = 256; // 16ms at 16kHz
  const minHopForCap = Math.ceil((trimmed.length - fftSize) / Math.max(1, maxFrames - 1));
  const hop = Math.max(defaultHop, minHopForCap);

  const fb = getMelFilterbank(fftSize, TARGET_SAMPLE_RATE);
  const rawFrames: AcousticFrame[] = [];
  let maxRms = 0;

  for (let pos = 0; pos + fftSize <= trimmed.length; pos += hop) {
    const slice = trimmed.subarray(pos, pos + pitchWin);
    let sumSq = 0;
    for (let i = 0; i < slice.length; i++) {
      sumSq += slice[i] * slice[i];
    }
    const rms = Math.sqrt(sumSq / slice.length);
    if (rms > maxRms) maxRms = rms;

    rawFrames.push({
      rms,
      energyNorm: 0,
      pitchHz: null,
      pitchSemitone: null,
      mfcc: computeMfcc(slice, fb),
    });
  }

  const voicedThreshold = Math.max(0.012, maxRms * 0.14);
  const voicedF0: number[] = [];

  for (let idx = 0; idx < rawFrames.length; idx++) {
    const frame = rawFrames[idx];
    frame.energyNorm = maxRms > 0 ? Math.min(1, frame.rms / maxRms) : 0;
    if (frame.rms >= voicedThreshold) {
      const start = idx * hop;
      const slice = trimmed.subarray(start, start + pitchWin);
      const f0 = estimatePitchYin(slice, TARGET_SAMPLE_RATE);
      if (f0 !== null) {
        frame.pitchHz = f0;
        voicedF0.push(f0);
      }
    }
  }

  // Smooth isolated octave jumps using a 3-frame median filter
  for (let i = 1; i < rawFrames.length - 1; i++) {
    const a = rawFrames[i - 1].pitchHz;
    const b = rawFrames[i].pitchHz;
    const c = rawFrames[i + 1].pitchHz;
    if (b !== null && a !== null && c !== null) {
      const m = median([a, b, c])!;
      if (Math.abs(12 * Math.log2(b / m)) > 7) {
        rawFrames[i].pitchHz = m;
      }
    }
  }

  const medHz = median(voicedF0);
  if (medHz !== null && medHz > 0) {
    for (const frame of rawFrames) {
      if (frame.pitchHz !== null) {
        const semi = 12 * Math.log2(frame.pitchHz / medHz);
        frame.pitchSemitone = Math.max(-12, Math.min(12, semi));
      }
    }
  }

  return { frames: rawFrames, durationSec, medianHz: medHz ? Math.round(medHz) : null };
}

function mfccCosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA < 1e-8 || normB < 1e-8) return 0.5;
  const cos = Math.max(-1, Math.min(1, dot / Math.sqrt(normA * normB)));
  return (1 - cos) / 2; // [0..1]
}

interface DtwResult {
  path: Array<[number, number]>;
  meanTimbreDist: number;
}

/**
 * Sakoe-Chiba band-constrained DTW alignment between sample and user acoustic frames.
 */
function alignFramesDtw(sample: AcousticFrame[], user: AcousticFrame[]): DtwResult {
  const n = sample.length;
  const m = user.length;
  if (n === 0 || m === 0) {
    return { path: [], meanTimbreDist: 0.5 };
  }

  const band = Math.max(12, Math.abs(n - m) + Math.floor(Math.max(n, m) * 0.35));
  const INF = 1e12;
  const dp = new Float32Array((n + 1) * (m + 1));
  const back = new Uint8Array((n + 1) * (m + 1)); // 1=diag, 2=up(sample), 3=left(user)
  dp.fill(INF);
  dp[0] = 0;

  const stride = m + 1;
  for (let i = 1; i <= n; i++) {
    const centerJ = Math.round((i * m) / n);
    const jStart = Math.max(1, centerJ - band);
    const jEnd = Math.min(m, centerJ + band);
    const sf = sample[i - 1];

    for (let j = jStart; j <= jEnd; j++) {
      const uf = user[j - 1];
      const timbreDist = mfccCosineDistance(sf.mfcc, uf.mfcc);
      const energyDist = Math.abs(sf.energyNorm - uf.energyNorm);
      let pitchDist = 0;
      if (sf.pitchSemitone !== null && uf.pitchSemitone !== null) {
        pitchDist = Math.min(1, Math.abs(sf.pitchSemitone - uf.pitchSemitone) / 10);
      }
      const localCost = timbreDist * 0.72 + energyDist * 0.14 + pitchDist * 0.14;

      const idx = i * stride + j;
      const dDiag = dp[(i - 1) * stride + (j - 1)];
      const dUp = dp[(i - 1) * stride + j];
      const dLeft = dp[i * stride + (j - 1)];

      if (dDiag <= dUp && dDiag <= dLeft) {
        dp[idx] = dDiag + localCost;
        back[idx] = 1;
      } else if (dUp <= dLeft) {
        dp[idx] = dUp + localCost;
        back[idx] = 2;
      } else {
        dp[idx] = dLeft + localCost;
        back[idx] = 3;
      }
    }
  }

  const path: Array<[number, number]> = [];
  let i = n;
  let j = m;
  let timbreSum = 0;

  while (i > 0 && j > 0) {
    path.push([i - 1, j - 1]);
    timbreSum += mfccCosineDistance(sample[i - 1].mfcc, user[j - 1].mfcc);
    const dir = back[i * stride + j];
    if (dir === 1) {
      i--;
      j--;
    } else if (dir === 2) {
      i--;
    } else if (dir === 3) {
      j--;
    } else {
      break;
    }
  }
  path.reverse();

  return {
    path,
    meanTimbreDist: path.length > 0 ? timbreSum / path.length : 0.5,
  };
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const denom = Math.sqrt(dx * dy);
  return denom > 1e-6 ? num / denom : 0;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  let mean = 0;
  for (const v of values) mean += v;
  mean /= values.length;
  let sq = 0;
  for (const v of values) sq += (v - mean) * (v - mean);
  return Math.sqrt(sq / values.length);
}

function resampleNullableCurve(
  values: Array<number | null>,
  targetLen = CURVE_POINTS,
): Array<number | null> {
  if (values.length === 0) return Array.from({ length: targetLen }, () => null);
  const out: Array<number | null> = [];
  for (let k = 0; k < targetLen; k++) {
    const start = Math.floor((k * values.length) / targetLen);
    const end = Math.max(start + 1, Math.floor(((k + 1) * values.length) / targetLen));
    let sum = 0;
    let count = 0;
    for (let i = start; i < end && i < values.length; i++) {
      const v = values[i];
      if (v !== null) {
        sum += v;
        count++;
      }
    }
    out.push(count > 0 ? Number((sum / count).toFixed(2)) : null);
  }
  return out;
}

function resampleNumericCurve(values: number[], targetLen = CURVE_POINTS): number[] {
  if (values.length === 0) return Array.from({ length: targetLen }, () => 0);
  const out: number[] = [];
  for (let k = 0; k < targetLen; k++) {
    const start = Math.floor((k * values.length) / targetLen);
    const end = Math.max(start + 1, Math.floor(((k + 1) * values.length) / targetLen));
    let sum = 0;
    let count = 0;
    for (let i = start; i < end && i < values.length; i++) {
      sum += values[i];
      count++;
    }
    out.push(count > 0 ? Number((sum / count).toFixed(2)) : 0);
  }
  return out;
}

function endingSlope(curve: Array<number | null>): number | null {
  const voiced: Array<{ x: number; y: number }> = [];
  const start = Math.floor(curve.length * 0.6);
  for (let i = start; i < curve.length; i++) {
    const v = curve[i];
    if (v !== null) voiced.push({ x: i, y: v });
  }
  if (voiced.length < 3) return null;
  const first = voiced[0];
  const last = voiced[voiced.length - 1];
  return last.y - first.y;
}

/**
 * Analyze user's recording solo (useful when sample PCM is unavailable, e.g. YouTube iframe).
 */
export function analyzeSoloPitch(
  rawPcm: Float32Array,
  sampleRate: number,
): SoloPitchSummary | null {
  const res = extractAcousticFrames(rawPcm, sampleRate);
  if (res.frames.length < 4) return null;

  const semiVals = res.frames.map((f) => f.pitchSemitone).filter((v): v is number => v !== null);
  const pitchCurve = resampleNullableCurve(
    res.frames.map((f) => f.pitchSemitone),
    CURVE_POINTS,
  );
  let minS = 0;
  let maxS = 0;
  for (const v of semiVals) {
    if (v < minS) minS = v;
    if (v > maxS) maxS = v;
  }
  const slope = endingSlope(pitchCurve);
  let endingDirection: SoloPitchSummary["endingDirection"] = "flat";
  if (slope !== null) {
    if (slope > 1.8) endingDirection = "rising";
    else if (slope < -1.8) endingDirection = "falling";
  }

  return {
    durationSec: Number(res.durationSec.toFixed(2)),
    medianHz: res.medianHz,
    rangeSemitones: Number((maxS - minS).toFixed(1)),
    pitchCurve,
    endingDirection,
  };
}

/**
 * Compare Sample (A) and Shadowed Recording (B) across Pitch/Intonation, Timing/Rhythm, and Timbre/MFCC.
 */
export function compareProsody(
  samplePcm: Float32Array,
  sampleRate: number,
  userPcm: Float32Array,
  userRate: number,
): ProsodyComparison | null {
  const sample = extractAcousticFrames(samplePcm, sampleRate);
  const user = extractAcousticFrames(userPcm, userRate);
  if (sample.frames.length < 4 || user.frames.length < 4) {
    return null;
  }

  const dtw = alignFramesDtw(sample.frames, user.frames);
  const { path, meanTimbreDist } = dtw;
  if (path.length < 3) return null;

  // Aligned curves & pitch pairs
  const alignedSamplePitch: Array<number | null> = [];
  const alignedUserPitch: Array<number | null> = [];
  const alignedSampleEnergy: number[] = [];
  const alignedUserEnergy: number[] = [];
  const pitchPairS: number[] = [];
  const pitchPairU: number[] = [];
  let pitchErrSum = 0;
  let warpDevSum = 0;
  const n = sample.frames.length;
  const m = user.frames.length;

  for (const [si, ui] of path) {
    const sf = sample.frames[si];
    const uf = user.frames[ui];
    alignedSamplePitch.push(sf.pitchSemitone);
    alignedUserPitch.push(uf.pitchSemitone);
    alignedSampleEnergy.push(sf.energyNorm);
    alignedUserEnergy.push(uf.energyNorm);

    if (sf.pitchSemitone !== null && uf.pitchSemitone !== null) {
      pitchPairS.push(sf.pitchSemitone);
      pitchPairU.push(uf.pitchSemitone);
      pitchErrSum += Math.abs(sf.pitchSemitone - uf.pitchSemitone);
    }

    const expectedU = (si / Math.max(1, n - 1)) * Math.max(1, m - 1);
    warpDevSum += Math.abs(ui - expectedU) / Math.max(1, m - 1);
  }

  // 1. Pitch / Intonation score (0..100)
  let pitchScore = 70;
  if (pitchPairS.length >= 4) {
    const corr = pearsonCorrelation(pitchPairS, pitchPairU); // [-1..1]
    const corrScore = Math.max(0, Math.min(100, ((corr + 0.35) / 1.25) * 100));
    const meanErr = pitchErrSum / pitchPairS.length; // semitones
    const errScore = Math.max(0, Math.min(100, 100 - Math.max(0, meanErr - 0.8) * 14));
    pitchScore = Math.round(corrScore * 0.58 + errScore * 0.42);
  }

  // 2. Timing / Rhythm score (0..100)
  const durRatio = sample.durationSec > 0.15 ? user.durationSec / sample.durationSec : 1;
  const durPenalty = Math.min(1, Math.abs(durRatio - 1) / 0.75);
  const meanWarpDev = warpDevSum / path.length;
  const warpPenalty = Math.min(1, Math.max(0, meanWarpDev - 0.04) / 0.22);
  const timingScore = Math.round(
    Math.max(0, Math.min(100, 100 - durPenalty * 55 - warpPenalty * 45)),
  );

  // 3. Timbre / Pronunciation score (0..100)
  // Cross-speaker MFCC cosine distance typically sits in [0.10 .. 0.48]
  const timbreScore = Math.round(
    Math.max(0, Math.min(100, 100 - Math.max(0, meanTimbreDist - 0.06) * 210)),
  );

  const overallScore = Math.round(pitchScore * 0.35 + timingScore * 0.3 + timbreScore * 0.35);

  // Resample aligned curves for compact SVG rendering
  const samplePitchCurve = resampleNullableCurve(alignedSamplePitch, CURVE_POINTS);
  const userPitchCurve = resampleNullableCurve(alignedUserPitch, CURVE_POINTS);
  const sampleEnergyCurve = resampleNumericCurve(alignedSampleEnergy, CURVE_POINTS);
  const userEnergyCurve = resampleNumericCurve(alignedUserEnergy, CURVE_POINTS);

  // Identify up to 2 mismatch regions (pitch / timbre)
  const mismatchRegions: MismatchRegion[] = [];
  const segCount = 6;
  let worstTimbreSeg = -1;
  let worstTimbreVal = 0;
  let worstPitchSeg = -1;
  let worstPitchVal = 0;

  for (let s = 0; s < segCount; s++) {
    const start = Math.floor((s * path.length) / segCount);
    const end = Math.max(start + 1, Math.floor(((s + 1) * path.length) / segCount));
    let tSum = 0;
    let pSum = 0;
    let pCnt = 0;
    for (let k = start; k < end; k++) {
      const [si, ui] = path[k];
      tSum += mfccCosineDistance(sample.frames[si].mfcc, user.frames[ui].mfcc);
      const sp = sample.frames[si].pitchSemitone;
      const up = user.frames[ui].pitchSemitone;
      if (sp !== null && up !== null) {
        pSum += Math.abs(sp - up);
        pCnt++;
      }
    }
    const avgT = tSum / (end - start);
    if (avgT > worstTimbreVal) {
      worstTimbreVal = avgT;
      worstTimbreSeg = s;
    }
    if (pCnt >= 2) {
      const avgP = pSum / pCnt;
      if (avgP > worstPitchVal) {
        worstPitchVal = avgP;
        worstPitchSeg = s;
      }
    }
  }

  if (worstPitchSeg >= 0 && worstPitchVal >= 3.2) {
    mismatchRegions.push({
      startRatio: worstPitchSeg / segCount,
      endRatio: (worstPitchSeg + 1) / segCount,
      kind: "pitch",
    });
  }
  if (worstTimbreSeg >= 0 && worstTimbreVal >= 0.28 && worstTimbreSeg !== worstPitchSeg) {
    mismatchRegions.push({
      startRatio: worstTimbreSeg / segCount,
      endRatio: (worstTimbreSeg + 1) / segCount,
      kind: "timbre",
    });
  }

  // Generate actionable coaching tips
  const tips: ProsodyTip[] = [];
  const sampleEndSlope = endingSlope(samplePitchCurve);
  const userEndSlope = endingSlope(userPitchCurve);
  if (sampleEndSlope !== null && userEndSlope !== null) {
    if (sampleEndSlope > 2.2 && userEndSlope < 0.8) {
      tips.push({ code: "end_rising_missing" });
    } else if (sampleEndSlope < -2.2 && userEndSlope > -0.8) {
      tips.push({ code: "end_falling_missing" });
    }
  }

  const sStd = stdDev(pitchPairS);
  const uStd = stdDev(pitchPairU);
  if (sStd >= 1.8 && uStd < sStd * 0.55) {
    tips.push({ code: "pitch_too_flat" });
  }

  if (durRatio < 0.78) {
    tips.push({ code: "pace_too_fast" });
  } else if (durRatio > 1.28) {
    tips.push({ code: "pace_too_slow" });
  } else if (meanWarpDev > 0.14) {
    tips.push({ code: "timing_uneven" });
  }

  if (worstTimbreSeg >= 0 && worstTimbreVal >= 0.3 && timbreScore < 78) {
    tips.push({
      code: "timbre_segment_off",
      positionPct: Math.round(((worstTimbreSeg + 0.5) / segCount) * 100),
    });
  }

  if (tips.length === 0) {
    tips.push({ code: "great_match" });
  }

  return {
    overallScore,
    pitchScore,
    timingScore,
    timbreScore,
    sampleDurationSec: Number(sample.durationSec.toFixed(2)),
    userDurationSec: Number(user.durationSec.toFixed(2)),
    sampleMedianHz: sample.medianHz,
    userMedianHz: user.medianHz,
    samplePitchCurve,
    userPitchCurve,
    sampleEnergyCurve,
    userEnergyCurve,
    mismatchRegions,
    tips: tips.slice(0, 3),
  };
}

/**
 * Decode an audio Blob into raw mono Float32 PCM samples + sampleRate using Web Audio API.
 */
export async function decodeBlobToPcm(
  blob: Blob,
): Promise<{ pcm: Float32Array; sampleRate: number } | null> {
  if (typeof AudioContext === "undefined") return null;
  let ctx: AudioContext | null = null;
  try {
    const buffer = await blob.arrayBuffer();
    ctx = new AudioContext();
    const audioBuffer = await ctx.decodeAudioData(buffer);
    const pcm = new Float32Array(audioBuffer.getChannelData(0));
    return { pcm, sampleRate: audioBuffer.sampleRate };
  } catch {
    return null;
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}
