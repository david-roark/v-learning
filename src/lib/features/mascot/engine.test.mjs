import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_MASCOT_NAME,
  computeMascotMood,
  computeMascotStage,
  normalizeMascotSpecies,
  pickMascotMessageKey,
  pickTapAction,
  resolveMascotName,
} from "./engine.ts";

test("resolveMascotName falls back to V-Learning and trims/caps at 24 chars", () => {
  assert.equal(resolveMascotName(undefined), DEFAULT_MASCOT_NAME);
  assert.equal(resolveMascotName(null), DEFAULT_MASCOT_NAME);
  assert.equal(resolveMascotName("   "), DEFAULT_MASCOT_NAME);
  assert.equal(resolveMascotName("  Vito  "), "Vito");
  assert.equal(resolveMascotName("ABCDEFGHIJKLMNOPQRSTUVWXYZ1234"), "ABCDEFGHIJKLMNOPQRSTUVWX");
});

test("computeMascotStage maps matureCards across all 5 stages", () => {
  assert.deepEqual(computeMascotStage(-5), {
    stage: 1,
    titleKey: "mascot.stage.1",
    minMature: 0,
    nextMature: 25,
    progressPct: 0,
  });
  assert.equal(computeMascotStage(0).stage, 1);
  assert.equal(computeMascotStage(24).stage, 1);
  assert.equal(computeMascotStage(25).stage, 2);
  assert.equal(computeMascotStage(99).stage, 2);
  assert.equal(computeMascotStage(100).stage, 3);
  assert.equal(computeMascotStage(299).stage, 3);
  assert.equal(computeMascotStage(300).stage, 4);
  assert.equal(computeMascotStage(799).stage, 4);
  assert.deepEqual(computeMascotStage(800), {
    stage: 5,
    titleKey: "mascot.stage.5",
    minMature: 800,
    nextMature: null,
    progressPct: 100,
  });
  assert.equal(computeMascotStage(1200).progressPct, 100);
});

test("computeMascotMood returns all 5 moods accurately", () => {
  assert.equal(
    computeMascotMood({
      reviewedToday: 20,
      dailyGoal: 20,
      dueRemaining: 5,
      streakDays: 3,
      matureCards: 10,
      hourOfDay: 10,
    }),
    "celebrating",
  );

  assert.equal(
    computeMascotMood({
      reviewedToday: 0,
      dailyGoal: 20,
      dueRemaining: 0,
      streakDays: 3,
      matureCards: 10,
      hourOfDay: 21,
    }),
    "zen",
  );

  assert.equal(
    computeMascotMood({
      reviewedToday: 5,
      dailyGoal: 20,
      dueRemaining: 10,
      streakDays: 0,
      matureCards: 10,
      hourOfDay: 14,
    }),
    "focused",
  );

  assert.equal(
    computeMascotMood({
      reviewedToday: 0,
      dailyGoal: 20,
      dueRemaining: 10,
      streakDays: 4,
      matureCards: 10,
      hourOfDay: 19,
    }),
    "sleepy",
  );

  assert.equal(
    computeMascotMood({
      reviewedToday: 0,
      dailyGoal: 20,
      dueRemaining: 10,
      streakDays: 4,
      matureCards: 10,
      hourOfDay: 20,
    }),
    "worried",
  );
});

test("pickMascotMessageKey cycles between 0 and 1", () => {
  assert.equal(pickMascotMessageKey("focused", 0), "mascot.msg.focused.0");
  assert.equal(pickMascotMessageKey("focused", 1), "mascot.msg.focused.1");
  assert.equal(pickMascotMessageKey("focused", 2), "mascot.msg.focused.0");
});

test("pickTapAction adapts to mood and stage", () => {
  assert.equal(pickTapAction("celebrating", 2, 0), "cheer");
  assert.equal(pickTapAction("celebrating", 2, 1), "sparkle");
  assert.equal(pickTapAction("celebrating", 2, 2), "quack");
  assert.equal(pickTapAction("worried", 1, 0), "wiggle");
  assert.equal(pickTapAction("sleepy", 1, 1), "quack");
  assert.equal(pickTapAction("zen", 5, 0), "sparkle");
  assert.equal(pickTapAction("focused", 3, 0), "hop");
  assert.equal(pickTapAction("focused", 4, 0), "sparkle");
  assert.equal(pickTapAction("focused", 5, 1), "quack");
});

test("normalizeMascotSpecies validates known species and falls back to duck", () => {
  assert.equal(normalizeMascotSpecies("duck"), "duck");
  assert.equal(normalizeMascotSpecies("cat"), "cat");
  assert.equal(normalizeMascotSpecies("owl"), "owl");
  assert.equal(normalizeMascotSpecies("sprout"), "sprout");
  assert.equal(normalizeMascotSpecies("dragon"), "duck");
  assert.equal(normalizeMascotSpecies(null), "duck");
  assert.equal(normalizeMascotSpecies(undefined), "duck");
});
