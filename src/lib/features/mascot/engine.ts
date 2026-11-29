import type {
  MascotAction,
  MascotMessageKey,
  MascotMood,
  MascotSpeciesId,
  MascotStage,
  MascotStageId,
  MascotStageTitleKey,
  MascotStateInput,
} from "./types";

export const DEFAULT_MASCOT_NAME = "V-Learning";
export const DEFAULT_MASCOT_SPECIES: MascotSpeciesId = "duck";
export const MASCOT_SPECIES_IDS: readonly MascotSpeciesId[] = ["duck", "cat", "owl", "sprout"];

export function normalizeMascotSpecies(raw: unknown): MascotSpeciesId {
  if (typeof raw === "string" && MASCOT_SPECIES_IDS.includes(raw as MascotSpeciesId)) {
    return raw as MascotSpeciesId;
  }
  return DEFAULT_MASCOT_SPECIES;
}

const STAGE_DEFS: ReadonlyArray<{
  stage: MascotStageId;
  titleKey: MascotStageTitleKey;
  minMature: number;
  nextMature: number | null;
}> = [
  { stage: 1, titleKey: "mascot.stage.1", minMature: 0, nextMature: 25 },
  { stage: 2, titleKey: "mascot.stage.2", minMature: 25, nextMature: 100 },
  { stage: 3, titleKey: "mascot.stage.3", minMature: 100, nextMature: 300 },
  { stage: 4, titleKey: "mascot.stage.4", minMature: 300, nextMature: 800 },
  { stage: 5, titleKey: "mascot.stage.5", minMature: 800, nextMature: null },
];

export function resolveMascotName(raw?: string | null): string {
  const trimmed = (raw ?? "").trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : DEFAULT_MASCOT_NAME;
}

export function computeMascotStage(matureCards: number): MascotStage {
  const count = Number.isFinite(matureCards) ? Math.max(0, Math.floor(matureCards)) : 0;
  let def = STAGE_DEFS[0];
  for (const candidate of STAGE_DEFS) {
    if (count >= candidate.minMature) {
      def = candidate;
    }
  }

  if (def.nextMature === null) {
    return { ...def, progressPct: 100 };
  }

  const span = def.nextMature - def.minMature;
  const pct =
    span > 0 ? Math.min(100, Math.max(0, Math.round(((count - def.minMature) / span) * 100))) : 0;
  return { ...def, progressPct: pct };
}

export function computeMascotMood(input: MascotStateInput): MascotMood {
  const goal = Math.max(1, input.dailyGoal);
  if (input.reviewedToday >= goal) return "celebrating";
  if (input.dueRemaining <= 0) return "zen";
  if (input.reviewedToday > 0) return "focused";
  const hour = input.hourOfDay ?? new Date().getHours();
  if (input.streakDays > 0 && hour >= 20) return "worried";
  return "sleepy";
}

export function pickMascotMessageKey(mood: MascotMood, tapCount: number): MascotMessageKey {
  const idx = (Math.abs(Math.floor(tapCount)) % 2) as 0 | 1;
  return `mascot.msg.${mood}.${idx}`;
}

type TapAction = Exclude<MascotAction, "idle">;

const TAP_ACTIONS_BY_MOOD: Record<MascotMood, readonly TapAction[]> = {
  celebrating: ["cheer", "sparkle", "quack"],
  worried: ["wiggle", "hop", "quack"],
  sleepy: ["wiggle", "quack", "hop"],
  zen: ["sparkle", "hop", "quack"],
  focused: ["hop", "quack", "wiggle"],
};

const FOCUSED_HIGH_STAGE_ACTIONS: readonly TapAction[] = ["sparkle", "quack", "hop", "wiggle"];

export function pickTapAction(
  mood: MascotMood,
  stage: MascotStageId,
  tapCount: number,
): TapAction {
  const pool =
    mood === "focused" && stage >= 4 ? FOCUSED_HIGH_STAGE_ACTIONS : TAP_ACTIONS_BY_MOOD[mood];
  const idx = Math.abs(Math.floor(tapCount)) % pool.length;
  return pool[idx];
}
