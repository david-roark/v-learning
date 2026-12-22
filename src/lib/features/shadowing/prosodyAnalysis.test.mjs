import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeSoloPitch,
  compareProsody,
  downsampleMono,
  estimatePitchYin,
  trimSilence,
} from "./prosodyAnalysis.ts";

function synthesizeHarmonicSignal(sampleRate, durationSec, f0Fn) {
  const len = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const f0 = f0Fn(t, durationSec);
    phase += (2 * Math.PI * f0) / sampleRate;
    // Harmonic speech-like tone with slight envelope shaping
    const env = Math.sin(Math.PI * (i / Math.max(1, len - 1))) * 0.7 + 0.15;
    out[i] =
      env *
      (0.55 * Math.sin(phase) +
        0.28 * Math.sin(2 * phase) +
        0.15 * Math.sin(3 * phase) +
        0.08 * Math.sin(4 * phase));
  }
  return out;
}

test("estimatePitchYin accurately detects fundamental frequency", () => {
  const sr = 16000;
  const frame150 = synthesizeHarmonicSignal(sr, 0.04, () => 150);
  const p150 = estimatePitchYin(frame150, sr);
  assert.ok(p150 !== null && Math.abs(p150 - 150) < 4, `Expected ~150Hz, got ${p150}`);

  const frame240 = synthesizeHarmonicSignal(sr, 0.04, () => 240);
  const p240 = estimatePitchYin(frame240, sr);
  assert.ok(p240 !== null && Math.abs(p240 - 240) < 5, `Expected ~240Hz, got ${p240}`);
});

test("trimSilence removes leading and trailing silence cleanly", () => {
  const sr = 16000;
  const out = new Float32Array(sr); // 1 second
  // Put a 0.3s burst in the middle [0.35s .. 0.65s]
  const start = Math.floor(sr * 0.35);
  const end = Math.floor(sr * 0.65);
  for (let i = start; i < end; i++) {
    out[i] = 0.5 * Math.sin((2 * Math.PI * 180 * i) / sr);
  }
  const trimmed = trimSilence(out, sr);
  assert.ok(trimmed.length < out.length * 0.5, `Expected trimmed < 50%, got ${trimmed.length}`);
  assert.ok(trimmed.length > sr * 0.25);
});

test("downsampleMono scales sample length accurately", () => {
  const src = new Float32Array(48000);
  const ds = downsampleMono(src, 48000, 16000);
  assert.equal(ds.length, 16000);
});

test("compareProsody gives high pitchScore for same contour across octaves (male vs female)", () => {
  const sr = 16000;
  // Both rise smoothly from 1.0x to 1.4x over 0.9s
  const sample = synthesizeHarmonicSignal(sr, 0.9, (t, d) => 120 * (1 + 0.4 * (t / d)));
  const userFemale = synthesizeHarmonicSignal(sr, 0.92, (t, d) => 220 * (1 + 0.4 * (t / d)));

  const res = compareProsody(sample, sr, userFemale, sr);
  assert.ok(res !== null);
  assert.ok(res.pitchScore >= 85, `Expected high pitchScore >= 85, got ${res.pitchScore}`);
  assert.ok(res.timingScore >= 85, `Expected high timingScore >= 85, got ${res.timingScore}`);
  assert.ok(res.samplePitchCurve.length === 48);
  assert.ok(res.userPitchCurve.length === 48);
});

test("compareProsody flags inverted ending intonation and pace mismatch", () => {
  const sr = 16000;
  // Sample rises sharply at the end; user falls and is much faster
  const sample = synthesizeHarmonicSignal(sr, 1.2, (t, d) => 160 * (1 + 0.45 * (t / d)));
  const userBad = synthesizeHarmonicSignal(sr, 0.65, (t, d) => 190 * (1 - 0.35 * (t / d)));

  const res = compareProsody(sample, sr, userBad, sr);
  assert.ok(res !== null);
  assert.ok(res.pitchScore < 55, `Expected low pitchScore < 55, got ${res.pitchScore}`);
  assert.ok(res.tips.some((tip) => tip.code === "end_rising_missing"));
  assert.ok(res.tips.some((tip) => tip.code === "pace_too_fast"));
});

test("analyzeSoloPitch detects rising vs falling ending direction", () => {
  const sr = 16000;
  const rising = synthesizeHarmonicSignal(sr, 0.8, (t, d) => 140 * (1 + 0.45 * (t / d)));
  const resR = analyzeSoloPitch(rising, sr);
  assert.ok(resR !== null);
  assert.equal(resR.endingDirection, "rising");

  const falling = synthesizeHarmonicSignal(sr, 0.8, (t, d) => 220 * (1 - 0.35 * (t / d)));
  const resF = analyzeSoloPitch(falling, sr);
  assert.ok(resF !== null);
  assert.equal(resF.endingDirection, "falling");

  const flat = synthesizeHarmonicSignal(sr, 0.8, () => 180);
  const resFlat = analyzeSoloPitch(flat, sr);
  assert.ok(resFlat !== null);
  assert.equal(resFlat.endingDirection, "flat");
});

test("compareProsody returns great_match for identical signals", () => {
  const sr = 16000;
  const sig = synthesizeHarmonicSignal(
    sr,
    0.9,
    (t, d) => 150 * (1 + 0.3 * Math.sin((Math.PI * t) / d)),
  );
  const res = compareProsody(sig, sr, sig, sr);
  assert.ok(res !== null);
  assert.ok(res.overallScore >= 95, `Expected overallScore >= 95, got ${res.overallScore}`);
  assert.equal(res.mismatchRegions.length, 0);
  assert.ok(res.tips.some((tip) => tip.code === "great_match"));
});

test("compareProsody flags end_falling_missing and pace_too_slow", () => {
  const sr = 16000;
  const sampleFalling = synthesizeHarmonicSignal(sr, 0.8, (t, d) => 220 * (1 - 0.4 * (t / d)));
  const userSlowRising = synthesizeHarmonicSignal(sr, 1.35, (t, d) => 160 * (1 + 0.35 * (t / d)));
  const res = compareProsody(sampleFalling, sr, userSlowRising, sr);
  assert.ok(res !== null);
  assert.ok(res.tips.some((tip) => tip.code === "end_falling_missing"));
  assert.ok(res.tips.some((tip) => tip.code === "pace_too_slow"));
});

test("compareProsody flags pitch_too_flat when user intonation is monotone", () => {
  const sr = 16000;
  const expressive = synthesizeHarmonicSignal(
    sr,
    1.0,
    (t, d) => 150 * (1 + 0.45 * Math.sin((2 * Math.PI * t) / d)),
  );
  const monotone = synthesizeHarmonicSignal(sr, 1.0, () => 150);
  const res = compareProsody(expressive, sr, monotone, sr);
  assert.ok(res !== null);
  assert.ok(res.tips.some((tip) => tip.code === "pitch_too_flat"));
});

test("compareProsody and analyzeSoloPitch handle too-short and silent inputs safely", () => {
  const sr = 16000;
  const tooShort = new Float32Array(128);
  assert.equal(analyzeSoloPitch(tooShort, sr), null);
  assert.equal(compareProsody(tooShort, sr, tooShort, sr), null);

  const silence = new Float32Array(sr * 0.5);
  assert.equal(estimatePitchYin(silence.subarray(0, 512), sr), null);
  const soloSilence = analyzeSoloPitch(silence, sr);
  assert.ok(soloSilence === null || soloSilence.medianHz === null);
});

test("compareProsody returns great_match for identical signals", () => {
  const sr = 16000;
  const sig = synthesizeHarmonicSignal(
    sr,
    0.9,
    (t, d) => 150 * (1 + 0.3 * Math.sin((Math.PI * t) / d)),
  );
  const res = compareProsody(sig, sr, sig, sr);
  assert.ok(res !== null);
  assert.ok(res.overallScore >= 95, `Expected overallScore >= 95, got ${res.overallScore}`);
  assert.equal(res.mismatchRegions.length, 0);
  assert.ok(res.tips.some((tip) => tip.code === "great_match"));
});

test("compareProsody flags end_falling_missing and pace_too_slow", () => {
  const sr = 16000;
  const sampleFalling = synthesizeHarmonicSignal(sr, 0.8, (t, d) => 220 * (1 - 0.4 * (t / d)));
  const userSlowRising = synthesizeHarmonicSignal(sr, 1.35, (t, d) => 160 * (1 + 0.35 * (t / d)));
  const res = compareProsody(sampleFalling, sr, userSlowRising, sr);
  assert.ok(res !== null);
  assert.ok(res.tips.some((tip) => tip.code === "end_falling_missing"));
  assert.ok(res.tips.some((tip) => tip.code === "pace_too_slow"));
});

test("compareProsody flags pitch_too_flat when user intonation is monotone", () => {
  const sr = 16000;
  const expressive = synthesizeHarmonicSignal(
    sr,
    1.0,
    (t, d) => 150 * (1 + 0.45 * Math.sin((2 * Math.PI * t) / d)),
  );
  const monotone = synthesizeHarmonicSignal(sr, 1.0, () => 150);
  const res = compareProsody(expressive, sr, monotone, sr);
  assert.ok(res !== null);
  assert.ok(res.tips.some((tip) => tip.code === "pitch_too_flat"));
});

test("compareProsody and analyzeSoloPitch handle too-short and silent inputs safely", () => {
  const sr = 16000;
  const tooShort = new Float32Array(128);
  assert.equal(analyzeSoloPitch(tooShort, sr), null);
  assert.equal(compareProsody(tooShort, sr, tooShort, sr), null);

  const silence = new Float32Array(sr * 0.5);
  assert.equal(estimatePitchYin(silence.subarray(0, 512), sr), null);
  const soloSilence = analyzeSoloPitch(silence, sr);
  assert.ok(soloSilence === null || soloSilence.medianHz === null);
});
