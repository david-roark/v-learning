export type MascotSpeciesId = "duck" | "cat" | "owl" | "sprout";

export type MascotMood = "sleepy" | "focused" | "celebrating" | "worried" | "zen";

export type MascotStageId = 1 | 2 | 3 | 4 | 5;

export type MascotAction = "idle" | "hop" | "quack" | "wiggle" | "cheer" | "sparkle";

export type MascotStageTitleKey = `mascot.stage.${MascotStageId}`;

export type MascotMessageKey = `mascot.msg.${MascotMood}.${0 | 1}`;

export interface MascotStage {
  stage: MascotStageId;
  titleKey: MascotStageTitleKey;
  minMature: number;
  nextMature: number | null;
  progressPct: number;
}

export interface MascotStateInput {
  reviewedToday: number;
  dailyGoal: number;
  dueRemaining: number;
  streakDays: number;
  matureCards: number;
  hourOfDay?: number;
}

export interface MascotSpriteProps {
  mood: MascotMood;
  stage: MascotStageId;
  action: MascotAction;
}
