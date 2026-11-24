import { en } from "./locales/en";
import { vi, type TranslationKey } from "./locales/vi";

export type Locale = "vi" | "en";
export type { TranslationKey };

export const SUPPORTED_LOCALES: Array<{ id: Locale; label: string; nativeLabel: string }> = [
  { id: "vi", label: "Vietnamese", nativeLabel: "Tiếng Việt" },
  { id: "en", label: "English", nativeLabel: "English" },
];

const LOCALES: Record<Locale, Record<TranslationKey, string>> = { vi, en };
const STORAGE_KEY = "vlearning_locale";

function loadInitialLocale(): Locale {
  if (typeof window === "undefined") return "vi";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  return "vi";
}

export const i18nState = $state<{ locale: Locale }>({
  locale: loadInitialLocale(),
});

export function setLocale(next: Locale): void {
  i18nState.locale = next;
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
  }
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
}

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const dict = LOCALES[i18nState.locale] ?? vi;
  let text = dict[key] ?? vi[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
