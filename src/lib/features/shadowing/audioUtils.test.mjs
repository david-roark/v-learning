import assert from "node:assert/strict";
import test from "node:test";
import {
  computePaceMetrics,
  computeTimeDomainRms,
  countWords,
  createVadState,
  estimateSpeechDurationMs,
  stepVadState,
} from "./audioUtils.ts";

test("countWords counts whitespace-delimited words accurately", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   "), 0);
  assert.equal(countWords("Hello world"), 2);
  assert.equal(countWords("  One,  two, three! "), 3);
});

test("estimateSpeechDurationMs scales with word count and playback speed", () => {
  const empty = estimateSpeechDurationMs("", 1);
  assert.equal(empty, 1800);

  const normal = estimateSpeechDurationMs("This is a sample sentence.", 1);
  const slow = estimateSpeechDurationMs("This is a sample sentence.", 0.75);
  assert.equal(normal, 2450);
  assert.ok(slow > normal);
});

test("computePaceMetrics classifies good, fast, and slow speaking pace", () => {
  const good = computePaceMetrics("This is a sample sentence", 2500, 2.5);
  assert.ok(good);
  assert.equal(good.rating, "good");
  assert.equal(good.wordCount, 5);
  assert.equal(good.wpm, 120);
  assert.equal(good.diffPct, 0);

  const fast = computePaceMetrics("This is a sample sentence", 3000, 1.8);
  assert.ok(fast);
  assert.equal(fast.rating, "fast");
  assert.ok(fast.diffPct < -22);

  const slow = computePaceMetrics("This is a sample sentence", 2000, 3.2);
  assert.ok(slow);
  assert.equal(slow.rating, "slow");
  assert.ok(slow.diffPct > 25);

  assert.equal(computePaceMetrics("word", 1000, 0), null);
});

test("computeTimeDomainRms computes zero for silence and positive for signal", () => {
  assert.equal(computeTimeDomainRms([]), 0);
  assert.equal(computeTimeDomainRms([128, 128, 128, 128]), 0);
  const loud = computeTimeDomainRms([128, 192, 128, 64]);
  assert.ok(loud > 0.3);
});

test("stepVadState detects voice onset and auto-stops after trailing silence", () => {
  const vad = createVadState(0);
  // Ambient noise during calibration
  let res = stepVadState(vad, 0.005, 50);
  assert.equal(res.speechDetected, false);
  assert.equal(res.shouldStop, false);

  // Brief click should not trigger speechDetected
  res = stepVadState(vad, 0.1, 300);
  assert.equal(res.speechDetected, false);
  res = stepVadState(vad, 0.005, 340);
  assert.equal(res.speechDetected, false);

  // Sustained speech > 120ms triggers speechDetected
  stepVadState(vad, 0.12, 400);
  res = stepVadState(vad, 0.12, 550);
  assert.equal(res.speechDetected, true);
  assert.equal(res.speakingNow, true);
  assert.equal(res.shouldStop, false);

  // Short pause (400ms) does not stop yet
  res = stepVadState(vad, 0.004, 950);
  assert.equal(res.shouldStop, false);
  assert.ok(res.silenceProgress > 0 && res.silenceProgress < 1);

  // Silence >= 1100ms triggers auto-stop
  res = stepVadState(vad, 0.004, 1700);
  assert.equal(res.shouldStop, true);
  assert.equal(res.reason, "silence");
});

test("stepVadState times out cleanly when no speech is detected", () => {
  const vad = createVadState(1000);
  const res = stepVadState(vad, 0.005, 7600);
  assert.equal(res.shouldStop, true);
  assert.equal(res.reason, "no_speech");
});
