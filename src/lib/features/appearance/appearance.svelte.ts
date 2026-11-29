import {
  DEFAULT_MASCOT_NAME,
  DEFAULT_MASCOT_SPECIES,
  normalizeMascotSpecies,
} from "$lib/features/mascot/engine";
import type { MascotSpeciesId } from "$lib/features/mascot/types";
import type { FlashcardStudyMode } from "$lib/shared/types";

export type ThemeId =
  | "indigo"
  | "sepia"
  | "forest"
  | "lavender"
  | "dark-slate"
  | "midnight-oled";

export interface AppearanceSettings {
  theme: ThemeId;
  fontFamily: string;
  ipaFontFamily: string;
  fontSize: number;
  autoSepiaReader: boolean;
  defaultNewCardsPerDay: number;
  defaultDesiredRetention: number;
  autoPlayAudioOnReveal: boolean;
  defaultStudyMode: FlashcardStudyMode;
  mascotEnabled: boolean;
  mascotSpecies: MascotSpeciesId;
  mascotName: string;
}

export interface ThemeOption {
  id: ThemeId;
  name: string;
  descKey: string;
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  isDark: boolean;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "indigo",
    name: "Default Indigo",
    descKey: "settings.theme.indigoDesc",
    bg: "#F5F7FC",
    surface: "#FFFFFF",
    primary: "#4F5FE8",
    accent: "#1FA58F",
    isDark: false,
  },
  {
    id: "sepia",
    name: "Warm Sepia",
    descKey: "settings.theme.sepiaDesc",
    bg: "#F4ECD8",
    surface: "#FBF7EE",
    primary: "#8A5A2B",
    accent: "#1C7C6B",
    isDark: false,
  },
  {
    id: "forest",
    name: "Forest & Pine",
    descKey: "settings.theme.forestDesc",
    bg: "#EFF5F2",
    surface: "#F8FCFA",
    primary: "#1FA58F",
    accent: "#148572",
    isDark: false,
  },
  {
    id: "lavender",
    name: "Lavender Dusk",
    descKey: "settings.theme.lavenderDesc",
    bg: "#F5F3FA",
    surface: "#FCFAFF",
    primary: "#855FED",
    accent: "#7047DF",
    isDark: false,
  },
  {
    id: "dark-slate",
    name: "Dark Slate",
    descKey: "settings.theme.darkSlateDesc",
    bg: "#171C2B",
    surface: "#20283A",
    primary: "#8290FF",
    accent: "#34D399",
    isDark: true,
  },
  {
    id: "midnight-oled",
    name: "Midnight OLED",
    descKey: "settings.theme.midnightOledDesc",
    bg: "#000000",
    surface: "#0E121B",
    primary: "#7586FF",
    accent: "#34D399",
    isDark: true,
  },
];

export const GOOGLE_FONT_OPTIONS = [
  { value: '"Inter", "Noto Sans", sans-serif', label: "Inter (Modern & Clean)" },
  { value: '"Noto Sans", sans-serif', label: "Noto Sans (Multilingual & IPA)" },
  {
    value: '"Be Vietnam Pro", "Noto Sans", sans-serif',
    label: "Be Vietnam Pro (Vietnamese Optimized)",
  },
  { value: '"Plus Jakarta Sans", "Noto Sans", sans-serif', label: "Plus Jakarta Sans (Soft)" },
  { value: '"Noto Serif", Georgia, serif', label: "Noto Serif (Editorial)" },
];

export const IPA_FONT_OPTIONS = [
  { value: '"Noto Sans", "Inter", sans-serif', label: "Noto Sans (Standard IPA)" },
  { value: '"Inter", "Noto Sans", sans-serif', label: "Inter" },
  { value: '"JetBrains Mono", "Noto Sans", monospace', label: "JetBrains Mono (Monospace)" },
];

const STORAGE_KEY = "vlearning_appearance";

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  "clean-light": "indigo",
  "warm-sepia": "sepia",
  "forest-emerald": "forest",
  "dark-indigo": "dark-slate",
  "midnight-ocean": "dark-slate",
  "rose-twilight": "dark-slate",
  "amber-noir": "dark-slate",
  "nord-frost": "dark-slate",
};

const VALID_THEMES = new Set<ThemeId>([
  "indigo",
  "sepia",
  "forest",
  "lavender",
  "dark-slate",
  "midnight-oled",
]);

const DEFAULT_SETTINGS: AppearanceSettings = {
  theme: "indigo",
  fontFamily: GOOGLE_FONT_OPTIONS[0].value,
  ipaFontFamily: IPA_FONT_OPTIONS[0].value,
  fontSize: 16,
  autoSepiaReader: false,
  defaultNewCardsPerDay: 20,
  defaultDesiredRetention: 90,
  autoPlayAudioOnReveal: false,
  defaultStudyMode: "recognition",
  mascotEnabled: true,
  mascotSpecies: DEFAULT_MASCOT_SPECIES,
  mascotName: DEFAULT_MASCOT_NAME,
};

function normalizeTheme(rawTheme: unknown): ThemeId {
  if (typeof rawTheme === "string") {
    if (VALID_THEMES.has(rawTheme as ThemeId)) return rawTheme as ThemeId;
    if (rawTheme in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[rawTheme];
  }
  return DEFAULT_SETTINGS.theme;
}

function loadInitial(): AppearanceSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings> & { theme?: string };
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: normalizeTheme(parsed.theme),
      mascotSpecies: normalizeMascotSpecies(parsed.mascotSpecies),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const appearance = $state<AppearanceSettings>(loadInitial());

export function applyAppearance(s: AppearanceSettings, overrideTheme?: ThemeId): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", overrideTheme ?? s.theme);
  root.style.setProperty("--app-font-sans", s.fontFamily);
  root.style.setProperty("--app-font-ipa", s.ipaFontFamily);
  root.style.setProperty("--app-font-size", `${s.fontSize}px`);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

export function resetAppearance(): void {
  Object.assign(appearance, DEFAULT_SETTINGS);
  applyAppearance(appearance);
}
