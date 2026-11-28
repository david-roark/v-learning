# DESIGN.md — V-Learning Design System

This document is the authoritative visual and interaction specification for **V-Learning**. All UI components must implement these tokens and patterns via [`src/app.css`](src/app.css) and [`src/lib/features/appearance/appearance.svelte.ts`](src/lib/features/appearance/appearance.svelte.ts).

---

## 1. Design Philosophy

- **Visual Ergonomics:** Balanced contrast, soft surfaces, and dedicated reading/night palettes to minimize eye strain during long study sessions.
- **Focus First:** Minimal chrome during active study (`StudySession` Fullscreen/Focus mode) and reading (`ReaderView` Focus Reader mode).
- **Zero Distractions:** No social clutter (no user avatars, notification bells, or competitive leaderboards).

---

## 2. Typography

Defined on `:root` in [`src/app.css`](src/app.css) and scaled via `--app-font-size` (`14px`–`20px`, default `16px`):

- **UI & Body (`--app-font-sans`):** `"Inter", "Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` — optimized for Vietnamese diacritics and clean UI density.
- **IPA & Technical (`--app-font-ipa`, `.font-mono`):** `"Noto Sans", "Inter", sans-serif` — ensures full glyph coverage for IPA symbols (e.g., `/əˈrəʊmə/`, `/juːˈbɪk.wɪ.təs/`).
- **Long-form Reading (`--app-font-serif`, `.font-serif-reading`):** `"Noto Serif", Georgia, serif` — toggleable inside Smart Reader (`Serif` / `Sans`) with adjustable font size (`A-` / `A+`).

---

## 3. Six Ergonomic Themes

Themes are activated by setting `data-theme="<id>"` on `document.documentElement` (`:root`).
**Default theme:** `indigo` (Default Indigo — Light).

| Theme ID        | Display Name       | Mode         | Intended Use                                                       |
| :-------------- | :----------------- | :----------- | :----------------------------------------------------------------- |
| `indigo`        | **Default Indigo** | Light        | Standard V-Learning workspace (default)                            |
| `sepia`         | **Warm Sepia**     | Light (Warm) | Long-form reading & PDF study (also supports Auto-Sepia in Reader) |
| `forest`        | **Forest & Pine**  | Light (Calm) | Relaxed, low-stress study sessions                                 |
| `lavender`      | **Lavender Dusk**  | Light (Soft) | Creative & gentle contrast                                         |
| `dark-slate`    | **Dark Slate**     | Dark         | Comfortable evening study                                          |
| `midnight-oled` | **Midnight OLED**  | Pure Black   | Dark-room study & OLED battery savings                             |

---

## 4. Semantic Color & Elevation Tokens

All components **must** use the Tailwind v4 semantic utilities from `@theme inline` in [`src/app.css`](src/app.css):

### Surfaces, Borders & Text

| CSS Variable      | Tailwind Token       | Role                            | Default (`indigo`) | `dark-slate` |
| :---------------- | :------------------- | :------------------------------ | :----------------- | :----------- |
| `--bg-canvas`     | `bg-canvas`          | App background canvas           | `#f5f7fc`          | `#171c2b`    |
| `--bg-surface`    | `bg-surface`         | Primary cards, panels, modals   | `#ffffff`          | `#20283a`    |
| `--bg-elevated`   | `bg-elevated`        | Popovers, floating lookup cards | `#ffffff`          | `#263044`    |
| `--bg-subtle`     | `bg-subtle`          | Inputs, chips, secondary pills  | `#f1f5f9`          | `#1c2333`    |
| `--border`        | `border-line`        | Standard card/input borders     | `#e5e9f2`          | `#303a50`    |
| `--border-subtle` | `border-line-subtle` | Dividers, inner separators      | `#eef1f7`          | `#39455d`    |
| `--text-main`     | `text-ink`           | Primary headings & body text    | `#202944`          | `#f0f2fa`    |
| `--text-muted`    | `text-muted`         | Secondary labels & metadata     | `#647087`          | `#a4aec3`    |
| `--text-subtle`   | `text-subtle-ink`    | Placeholders, keyboard hints    | `#8b96ab`          | `#79859d`    |

### Brand & Semantic Accents

| Tailwind Token                                              | Role                                      | Default (`indigo`)                            |
| :---------------------------------------------------------- | :---------------------------------------- | :-------------------------------------------- |
| `primary` / `primary-hover` / `primary-soft` / `primary-fg` | Primary CTA, active nav, focus rings      | `#4f5fe8` / `#3e4dcf` / `#eef0ff` / `#ffffff` |
| `teal` / `teal-soft`                                        | Vietnamese meanings, mastered/good states | `#178a76` / `#e8f7f3`                         |
| `amber` / `amber-soft`                                      | Streaks, starred notes, warnings          | `#b87a14` / `#fff6e6`                         |
| `coral` / `coral-soft`                                      | Destructive actions, lapses, errors       | `#d14d41` / `#fff0ec`                         |
| `sky` / `sky-soft`                                          | Informational badges, audio/sync accents  | `#1e7cb8` / `#eaf5fc`                         |
| `violet` / `violet-soft`                                    | AI Practice, secondary highlights         | `#6d47d9` / `#f2edff`                         |

### Shadows

- `shadow-card`: Subtle resting elevation for cards and panels.
- `shadow-elevated`: Hovered cards, sticky toolbars, floating bars.
- `shadow-popover`: Modals, dropdowns, and `ReaderLookupPopup`.

---

## 5. FSRS Rating Color System

Used exclusively by [`RatingBar.svelte`](src/lib/features/study/components/RatingBar.svelte) for the 4 Spaced Repetition buttons:

| Rating    | Key | Background Token   | Border Token               | Foreground Token     |
| :-------- | :-: | :----------------- | :------------------------- | :------------------- |
| **Again** | `1` | `bg-fsrs-again-bg` | `border-fsrs-again-border` | `text-fsrs-again-fg` |
| **Hard**  | `2` | `bg-fsrs-hard-bg`  | `border-fsrs-hard-border`  | `text-fsrs-hard-fg`  |
| **Good**  | `3` | `bg-fsrs-good-bg`  | `border-fsrs-good-border`  | `text-fsrs-good-fg`  |
| **Easy**  | `4` | `bg-fsrs-easy-bg`  | `border-fsrs-easy-border`  | `text-fsrs-easy-fg`  |

---

## 6. Shape, Layout & Interaction Patterns

### Corner Radius Scale

- `rounded-lg` (`8px`): Small buttons, badges, `<kbd>` hints, inline tags.
- `rounded-xl` (`12px`): Inputs, selects, list rows, media previews (`DeckWordsView`).
- `rounded-2xl` (`16px`): Standard cards, modals, lookup popups, split-pane containers.
- `rounded-3xl` (`24px`): Hero flashcard container (`FlashcardView`).
- `rounded-full`: Pills, status dots, circular audio buttons.

### Navigation & Responsive Shell

- **Desktop:** Collapsible left `Sidebar` + `Topbar` with quick search trigger (`Ctrl+K`) and theme/status controls.
- **Mobile:** Responsive bottom navigation bar + compact top bar.
- **Focus Modes:**
  - **Study Focus Mode:** Hides sidebar, supports `F` fullscreen toggle, session timer, `?` keyboard shortcut cheat-sheet (`Space`/`Enter` reveal, `1–4` rate, `R` speak, `S` star, `E` edit, `Ctrl+Z` undo, `Esc` exit).
  - **Reader Focus Mode:** Hides sidebar, supports `A-`/`A+`, `Serif`/`Sans` toggle, optional Auto-Sepia, and side/floating captured-word panel.

### Offline Media Presentation

- **Audio:** Notes with `audioPath` play local `.mp3` first (`read_media_bytes`), falling back to TTS cache and OS TTS.
- **Images:** Notes with `imagePath` load via `read_media_data_url` (`loadNoteImage`) and render cleanly with `object-contain` inside `border-line-subtle bg-subtle/40`:
  - Flashcard Back (`FlashcardView`): `max-h-52` centered above the meaning pill.
  - Deck Inspector (`DeckWordsView`): `max-h-44` above the meaning pill.

---

## 7. Screen-to-Code Map

| Screen / Feature                                  | Implementation                                                                                                                                                                                                                                                                                                                                                  |
| :------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App Shell & Topbar (`Ctrl+K`)                     | [`src/routes/+page.svelte`](src/routes/+page.svelte), [`Sidebar.svelte`](src/lib/shared/components/Sidebar.svelte)                                                                                                                                                                                                                                              |
| Dashboard                                         | [`DashboardView.svelte`](src/lib/features/dashboard/DashboardView.svelte)                                                                                                                                                                                                                                                                                       |
| Study Session, Flashcard & FSRS Rating            | [`StudySession.svelte`](src/lib/features/study/components/StudySession.svelte), [`FlashcardView.svelte`](src/lib/features/study/components/FlashcardView.svelte), [`RatingBar.svelte`](src/lib/features/study/components/RatingBar.svelte)                                                                                                                      |
| Decks, Word Manager & Word Explorer               | [`DeckList.svelte`](src/lib/features/decks/components/DeckList.svelte), [`DeckWordsView.svelte`](src/lib/features/decks/components/DeckWordsView.svelte), [`WordExplorerView.svelte`](src/lib/features/decks/components/WordExplorerView.svelte)                                                                                                                |
| Bulk Import (CSV / TSV / Anki `.apkg`)            | [`BulkImportModal.svelte`](src/lib/features/decks/components/BulkImportModal.svelte)                                                                                                                                                                                                                                                                            |
| Card Editor                                       | [`NoteFormModal.svelte`](src/lib/features/card-editor/components/NoteFormModal.svelte)                                                                                                                                                                                                                                                                          |
| Smart Reader (Hub, Web, PDF, EPUB, Text, YouTube) | [`ReaderHome.svelte`](src/lib/features/reader/ReaderHome.svelte), [`ReaderView.svelte`](src/lib/features/reader/ReaderView.svelte), [`YouTubePlayer.svelte`](src/lib/features/reader/YouTubePlayer.svelte), [`ReaderLookupPopup.svelte`](src/lib/features/reader/ReaderLookupPopup.svelte)                                                                      |
| Dictionary & Desktop Quick Lookup                 | [`DictionaryView.svelte`](src/lib/features/dictionary/components/DictionaryView.svelte), [`src/routes/quick-lookup/+page.svelte`](src/routes/quick-lookup/+page.svelte)                                                                                                                                                                                         |
| Analytics & Heatmap                               | [`AnalyticsView.svelte`](src/lib/features/analytics/AnalyticsView.svelte)                                                                                                                                                                                                                                                                                       |
| Mini-Games (5 modes)                              | [`MiniGameView.svelte`](src/lib/features/games/MiniGameView.svelte), [`MatchPairsGame.svelte`](src/lib/features/games/MatchPairsGame.svelte), [`SpeedQuizGame.svelte`](src/lib/features/games/SpeedQuizGame.svelte), [`ClozeGame.svelte`](src/lib/features/games/ClozeGame.svelte), [`WordScrambleGame.svelte`](src/lib/features/games/WordScrambleGame.svelte) |
| Unified Settings & About                          | [`SettingsView.svelte`](src/lib/features/settings/SettingsView.svelte)                                                                                                                                                                                                                                                                                          |

---

## 8. UI Contributor Checklist

- [ ] Uses only semantic CSS/Tailwind v4 tokens (`bg-surface`, `text-ink`, `border-line`, etc.) — no raw palette colors (`zinc-*`, `slate-*`).
- [ ] Tested visually in both light (`indigo`, `sepia`) and dark (`dark-slate`, `midnight-oled`) themes.
- [ ] All new copy uses `t(...)` and exists in both `locales/vi.ts` and `locales/en.ts` (except English-only About section).
- [ ] Reuses shared components (`Select`, `ToastHost`) and respects Desktop + Mobile layouts.
