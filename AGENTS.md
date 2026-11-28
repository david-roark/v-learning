# AGENTS.md — V-Learning Repository Guide

This file defines the architecture, coding standards, design-system rules, and verification workflow for **V-Learning** so that every contributor and AI agent keeps the repository consistent.

> **UI & Visual Source of Truth:** Always follow [DESIGN.md](DESIGN.md) and [`src/app.css`](src/app.css) for all UI work.

---

## 1. Project Summary & Tech Stack

**V-Learning** is an offline-first English vocabulary & smart reading desktop/mobile application.

- **Frontend:** Svelte 5 (Runes), SvelteKit (`@sveltejs/adapter-static`), TypeScript (`strict`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-svelte`, `pdfjs-dist`
- **Backend:** Tauri v2, Rust (Edition 2024), `rusqlite` (SQLite bundled + FTS5), `fsrs`, `zip`, `reqwest` (rustls + webpki-roots), `flate2`
- **Data Pipeline:** Python (`scripts/dict-builder/`) to build Zstandard-compressed offline dictionary packs (`.db.zst`)

---

## 2. Core Product Principles

1. **Offline-First:**
   - User data lives in local SQLite (`<app_data_dir>/vlearning.db`).
   - Offline dictionary pack is a separate read-only SQLite FTS5 DB (`<app_data_dir>/dict.db`).
   - Note images & `.mp3` audio extracted from `.apkg` live under `<app_data_dir>/media/`.
   - Downloaded TTS audio is cached under `<app_data_dir>/audio/`, with OS/browser TTS fallback when offline.
   - Reader files and reading history are cached locally in IndexedDB/localStorage.
2. **Real Data Only:** Never introduce mock metrics, fake social features, avatars, notification bells, or leaderboards.
3. **Unified Settings:** All configuration (Appearance/Themes, Study Defaults, TTS, AI Practice, Sync/Backup, About) belongs in `src/lib/features/settings/SettingsView.svelte`. Do **not** re-introduce scattered settings modals.

---

## 3. Repository Structure

```text
src/
  app.css                         # 6-theme CSS variables & Tailwind v4 @theme inline tokens
  routes/
    +page.svelte                  # Main app shell (Sidebar, Topbar Ctrl+K, feature routing)
    quick-lookup/+page.svelte     # Desktop global-shortcut Quick Lookup window
  lib/
    features/
      analytics/                  # FSRS analytics, streak, heatmap, forecast
      appearance/                 # 6-theme store & font/study/reader preferences
      ai-practice/                # AI sentence evaluation modal & API
      card-editor/                # NoteFormModal (create/edit vocab & cloze)
      dashboard/                  # Home dashboard (goal, streak, quick actions, due decks)
      decks/                      # DeckList, DeckModal, DeckWordsView, WordExplorerView, BulkImportModal (CSV + .apkg)
      dictation/                  # DictationPanel & word-level diff engine
      dictionary/                 # Offline FTS5 + online dictionary lookup view
      games/                      # MiniGameView + 5 games (MatchPairs, SpeedQuiz, Cloze, WordScramble, Audio Catch)
      reader/                     # ReaderHome, ReaderView (Web, PDF, EPUB, TXT/MD, SRT/VTT), YouTubePlayer, ReaderLookupPopup
      settings/                   # Unified SettingsView (including English-only About section)
      shadowing/                  # ShadowingBar (audio speed, loop, mic practice)
      study/                      # StudySession, FlashcardView, RatingBar (FSRS)
      sync/                       # JSON/gzip backup, local snapshots, WebDAV, Google Drive OAuth sync
    shared/
      audio.ts                    # Offline note audio priority -> TTS cache -> OS TTS fallback
      media.ts                    # Offline note image loader (LRU-style data URL cache)
      i18n/                       # i18n.svelte.ts + locales/{vi,en}.ts + parity test
      components/                 # Sidebar, Select, ToastHost
      types.ts                    # Shared TypeScript interfaces matching Rust serde camelCase

src-tauri/src/
  anki/                           # Streaming .apkg importer (model field mapping, cloze unwrap, media extraction)
  commands/                       # Tauri #[tauri::command] handlers
  db/                             # SQLite init, migrations, repos (deck, note, card, analytics, dict, settings)
  dictionary/                     # Offline + online dictionary lookup & inflections
  media/                          # Note media storage/serving & TTS audio cache
  reader/                           # Web article & YouTube transcript fetcher, EPUB parser
  srs/                            # FSRS scheduling & interval previews
  sync/                           # Backup export/import/merge, local snapshots, WebDAV, Google Drive
  models.rs                       # Shared Rust structs (#[serde(rename_all = "camelCase")])
```

---

## 4. Frontend & Design System Rules

1. **Use Semantic Tokens Only:**
   - Always use semantic Tailwind classes mapped in `src/app.css` (e.g., `bg-canvas`, `bg-surface`, `bg-elevated`, `bg-subtle`, `border-line`, `border-line-subtle`, `text-ink`, `text-muted`, `text-subtle-ink`, `bg-primary`, `text-primary`, `bg-teal-soft`, `text-teal`, `bg-fsrs-good-bg`, etc.).
   - **Never** hardcode `zinc-*`, `slate-*`, `gray-*`, or `!important` dark-mode overrides. Every component must look crisp across all 6 themes (`indigo`, `sepia`, `forest`, `lavender`, `dark-slate`, `midnight-oled`).
2. **Svelte 5 Runes:**
   - Use `$state`, `$derived`, `$effect`, `$props` exclusively (no legacy `export let` or `$:` syntax).
   - Use `SvelteSet` / `SvelteMap` from `svelte/reactivity` when mutating sets/maps inside reactive logic.
   - Clean up async `$effect` work with a `cancelled` flag.
3. **i18n Policy:**
   - All user-facing strings must use `t("...")` from `$lib/shared/i18n/i18n.svelte`.
   - `src/lib/shared/i18n/locales/vi.ts` and `en.ts` must maintain **100% key parity** (enforced by `i18n.test.mjs`).
   - **Exception:** The **About V-Learning** section in `SettingsView.svelte` is intentionally kept in **English only** without i18n keys.
4. **Type Safety:**
   - Never use `any`; keep `src/lib/shared/types.ts` aligned with `src-tauri/src/models.rs` (`camelCase`).

---

## 5. Backend (Rust / Tauri v2) & Security Rules

1. **Strict Compiler & Clippy Lints:**
   - `unused_variables`, `unused_imports`, `dead_code`, and `unused_mut` are **denied** in `src-tauri/Cargo.toml`.
   - `cargo clippy --all-targets -- -D warnings` must pass with 0 warnings.
2. **Large File I/O:**
   - Never pass large binary files (such as `.apkg` archives) over Tauri IPC as JSON `number[]` arrays.
   - Use native file paths via `@tauri-apps/plugin-dialog` and stream directly from disk in Rust (`std::fs::File` + `std::io::copy`), using `async` Tauri commands so the UI stays responsive.
3. **Local Media Security:**
   - Note media files live in `<app_data_dir>/media/`. Store **filenames only** (never full paths) in `notes.audio_path` and `notes.image_path`.
   - Validate all requested media filenames against path traversal (`..`, `/`, `\`, `\0`, empty) before reading from disk.
4. **Database & Concurrency:**
   - Never hold `DbState` (`std::sync::Mutex<Connection>`) across `.await` points.
   - Preserve backwards compatibility on JSON backup payloads (`#[serde(default)]` for optional fields, `COALESCE` on `update_note` when media fields are omitted).

---

## 6. Verification & Git Hygiene

Run the full verification suite before committing:

```bash
npm run verify        # svelte-check, eslint, clippy, FE/Rust/Python unit tests
npm run format:check  # prettier + cargo fmt check
npm run build         # production static frontend build
```

- **Never commit:** `stitch_v_learning_design_system/`, `*.zip` design packages, `*.db` / `*.db-wal` / `*.db-shm`, or generated build artifacts.
- **Git push:** Never push to remote unless explicitly requested by the user.
