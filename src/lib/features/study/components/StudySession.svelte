<script lang="ts">
  import {
    ArrowLeft,
    CheckCircle2,
    HelpCircle,
    Maximize2,
    Minimize2,
    Pencil,
    Sparkles,
    Undo2,
    X,
  } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import AiPracticeModal from "$lib/features/ai-practice/AiPracticeModal.svelte";
  import { appearance } from "$lib/features/appearance/appearance.svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import NoteFormModal from "$lib/features/card-editor/components/NoteFormModal.svelte";
  import DictationPanel from "$lib/features/dictation/DictationPanel.svelte";
  import MascotAvatar from "$lib/features/mascot/MascotAvatar.svelte";
  import { computeMascotStage, resolveMascotName } from "$lib/features/mascot/engine";
  import ShadowingBar from "$lib/features/shadowing/ShadowingBar.svelte";
  import {
    fetchSampleAudioBlob,
    playWordAudio,
    speakWithTts,
    type AudioSpeed,
  } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { stripHtmlToText } from "$lib/shared/richText";
  import type {
    Card,
    DeckWithStats,
    FlashcardStudyMode,
    Note,
    Rating,
    StudyCard,
  } from "$lib/shared/types";
  import { studyApi } from "../api";
  import FlashcardView from "./FlashcardView.svelte";
  import RatingBar from "./RatingBar.svelte";

  interface Props {
    deck: DeckWithStats;
    matureCards?: number;
    onExit: () => void;
  }

  let { deck, matureCards = 0, onExit }: Props = $props();

  let queue = $state<StudyCard[]>([]);
  let currentIndex = $state(0);
  let revealed = $state(false);
  let studyMode = $state<FlashcardStudyMode>(appearance.defaultStudyMode);
  let audioSpeed = $state<AudioSpeed>(1.0);
  let loading = $state(true);
  let submitting = $state(false);
  let cardShownAt = $state(Date.now());
  let completedCount = $state(0);
  let reviewedItems = $state<Array<{ word: string; lapses: number }>>([]);
  let undoStack = $state<Array<{ index: number; card: Card }>>([]);
  let showAiPractice = $state(false);
  let editingNote = $state<Note | null>(null);
  let showShortcuts = $state(false);
  let isFullscreen = $state(false);
  let sessionSec = $state(0);
  let sessionTimer: ReturnType<typeof setInterval> | null = null;
  let lastAutoSpokenCardId = "";
  let lastAutoListenCardId = "";

  function setStudyMode(mode: FlashcardStudyMode) {
    studyMode = mode;
    appearance.defaultStudyMode = mode;
  }

  const currentCard = $derived(queue[currentIndex] ?? null);
  const progressPct = $derived(
    queue.length > 0 ? Math.min(100, Math.round((currentIndex / queue.length) * 100)) : 0,
  );
  const hardWords = $derived(
    [...reviewedItems]
      .sort((a, b) => b.lapses - a.lapses)
      .map((x) => x.word)
      .slice(0, 5),
  );

  const formattedTimer = $derived.by(() => {
    const m = Math.floor(sessionSec / 60);
    const s = sessionSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  });

  function speakText(text: string) {
    if (!currentCard) return;
    if (text === currentCard.note.word) {
      void playWordAudio(currentCard.note.word, text, audioSpeed, currentCard.note.audioPath);
    } else {
      speakWithTts(text, audioSpeed);
    }
  }

  $effect(() => {
    if (
      revealed &&
      appearance.autoPlayAudioOnReveal &&
      currentCard &&
      currentCard.card.id !== lastAutoSpokenCardId
    ) {
      lastAutoSpokenCardId = currentCard.card.id;
      speakText(currentCard.note.word);
    }
  });

  $effect(() => {
    if (
      studyMode === "listening" &&
      !revealed &&
      currentCard &&
      currentCard.card.id !== lastAutoListenCardId
    ) {
      lastAutoListenCardId = currentCard.card.id;
      const sample = currentCard.note.exampleSentence
        ? stripHtmlToText(currentCard.note.exampleSentence)
        : "";
      speakText(sample || currentCard.note.word);
    }
  });

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        isFullscreen = true;
      } else {
        await document.exitFullscreen();
        isFullscreen = false;
      }
    } catch {
      // ignore fullscreen denial
    }
  }

  async function handleToggleStar() {
    if (!currentCard) return;
    const note = currentCard.note;
    const prevTags = note.tags ?? [];
    const nextTags = prevTags.includes("starred")
      ? prevTags.filter((tg) => tg !== "starred")
      : [...prevTags, "starred"];
    await notesApi.update({
      id: note.id,
      word: note.word,
      ipa: note.ipa ?? undefined,
      meaning: note.meaning,
      exampleSentence: note.exampleSentence ?? undefined,
      collocations: note.collocations,
      tags: nextTags,
    });
    queue[currentIndex] = { ...currentCard, note: { ...note, tags: nextTags } };
  }

  async function loadQueue() {
    loading = true;
    try {
      queue = await studyApi.getQueue(deck.id, 50);
      currentIndex = 0;
      revealed = false;
      cardShownAt = Date.now();
    } finally {
      loading = false;
    }
  }

  async function handleRate(rating: Rating) {
    if (!currentCard || submitting) return;
    submitting = true;
    const durationMs = Date.now() - cardShownAt;
    const snapshot = { index: currentIndex, card: { ...currentCard.card } };

    try {
      await studyApi.submitReview(currentCard.card.id, rating, durationMs);
      undoStack = [...undoStack, snapshot];
      if (!reviewedItems.some((x) => x.word === currentCard.note.word)) {
        reviewedItems = [
          ...reviewedItems,
          { word: currentCard.note.word, lapses: currentCard.card.lapses + (rating === 1 ? 1 : 0) },
        ];
      }
      completedCount += 1;
      currentIndex += 1;
      revealed = false;
      cardShownAt = Date.now();
    } finally {
      submitting = false;
    }
  }

  async function handleUndo() {
    const last = undoStack[undoStack.length - 1];
    if (!last || submitting) return;
    submitting = true;
    try {
      await studyApi.undoReview(last.card);
      undoStack = undoStack.slice(0, -1);
      completedCount = Math.max(0, completedCount - 1);
      currentIndex = last.index;
      revealed = true;
      cardShownAt = Date.now();
    } finally {
      submitting = false;
    }
  }

  function handleNoteUpdated(updated?: Note) {
    if (!updated || !currentCard) return;
    queue[currentIndex] = { ...currentCard, note: updated };
  }

  function handleKeydown(e: KeyboardEvent) {
    if (editingNote || showAiPractice || loading) return;
    if (showShortcuts) {
      if (e.key === "Escape" || e.key === "?") {
        e.preventDefault();
        showShortcuts = false;
      }
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      void handleUndo();
      return;
    }
    if (e.key === "?") {
      e.preventDefault();
      showShortcuts = true;
      return;
    }
    if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      void toggleFullscreen();
      return;
    }
    if (!currentCard) {
      if (e.key === "Escape") onExit();
      return;
    }
    if (e.key === "Escape") {
      onExit();
      return;
    }
    if ((e.key === " " || e.key === "Enter") && !revealed) {
      e.preventDefault();
      revealed = true;
      return;
    }
    if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      speakText(currentCard.note.word);
      return;
    }
    if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      void handleToggleStar();
      return;
    }
    if (e.key.toLowerCase() === "e") {
      e.preventDefault();
      editingNote = currentCard.note;
      return;
    }
    if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
      e.preventDefault();
      handleRate(Number(e.key) as Rating);
    }
  }

  onMount(() => {
    loadQueue();
    sessionTimer = setInterval(() => {
      sessionSec += 1;
    }, 1000);
  });

  onDestroy(() => {
    if (sessionTimer) clearInterval(sessionTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="mx-auto flex max-w-2xl flex-col gap-5">
  <!-- Focus Top Bar -->
  <div class="flex flex-wrap items-center justify-between gap-2.5">
    <button
      type="button"
      onclick={onExit}
      class="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-xs transition hover:bg-subtle"
    >
      <ArrowLeft class="h-3.5 w-3.5" />
      <span>{t("study.exitFocus")}</span>
      <kbd
        class="hidden rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted sm:inline"
      >
        Esc
      </kbd>
    </button>

    <!-- Center Deck & Progress -->
    <div class="hidden min-w-44 flex-1 flex-col items-center sm:flex">
      <div class="flex items-center gap-2 text-xs">
        <span class="max-w-40 truncate font-bold text-ink">{deck.name}</span>
        <span
          class="rounded-full bg-primary-soft px-2 py-0.5 font-mono text-[10px] font-bold text-primary"
        >
          FSRS
        </span>
        {#if !loading && currentCard}
          <span class="font-mono text-[11px] text-muted">
            {currentIndex + 1}/{queue.length}
          </span>
        {/if}
      </div>
      <div class="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-subtle">
        <div
          class="h-full rounded-full bg-primary transition-all duration-300"
          style={`width: ${progressPct}%`}
        ></div>
      </div>
    </div>

    <!-- Right Controls -->
    <div class="flex flex-wrap items-center gap-1.5">
      <span
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] font-bold text-ink"
      >
        <span class="h-1.5 w-1.5 rounded-full bg-teal"></span>
        {formattedTimer}
      </span>

      {#if undoStack.length > 0}
        <button
          type="button"
          onclick={handleUndo}
          title="Ctrl+Z"
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
        >
          <Undo2 class="h-3.5 w-3.5" />
          <span class="hidden sm:inline">{t("study.undo")}</span>
        </button>
      {/if}

      {#if currentCard}
        <button
          type="button"
          onclick={() => (editingNote = currentCard.note)}
          title="E"
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1.5 text-xs font-medium text-ink hover:bg-subtle"
        >
          <Pencil class="h-3.5 w-3.5" />
        </button>
      {/if}

      <div class="flex rounded-xl border border-line bg-surface p-0.5 text-[11px]">
        {#each [0.8, 1.0, 1.2] as const as spd (spd)}
          <button
            type="button"
            onclick={() => (audioSpeed = spd)}
            class="rounded-lg px-2 py-1 font-mono transition {audioSpeed === spd
              ? 'bg-primary-soft font-bold text-primary'
              : 'text-muted hover:text-ink'}"
          >
            {spd}x
          </button>
        {/each}
      </div>

      <div class="flex rounded-xl border border-line bg-surface p-0.5 text-[11px]">
        {#each [{ id: "recognition", label: t("study.modeRecognition") }, { id: "reverse", label: t("study.modeReverse") }, { id: "typing", label: t("study.modeTyping") }, { id: "listening", label: t("study.modeListening") }] as const as m (m.id)}
          <button
            type="button"
            onclick={() => setStudyMode(m.id)}
            class="rounded-lg px-2 py-1 font-semibold transition {studyMode === m.id
              ? 'bg-primary-soft text-primary'
              : 'text-muted hover:text-ink'}"
          >
            {m.label}
          </button>
        {/each}
      </div>

      <!-- Quick 3-theme ergonomic switcher -->
      <div class="hidden rounded-xl border border-line bg-surface p-0.5 text-[11px] lg:flex">
        {#each [{ id: "indigo", label: t("study.themeClean") }, { id: "sepia", label: t("study.themeWarm") }, { id: "dark-slate", label: t("study.themeDark") }] as const as th (th.id)}
          <button
            type="button"
            onclick={() => (appearance.theme = th.id)}
            class="rounded-lg px-2 py-1 font-medium transition {appearance.theme === th.id
              ? 'bg-primary-soft font-semibold text-primary'
              : 'text-muted hover:text-ink'}"
          >
            {th.label}
          </button>
        {/each}
      </div>

      <button
        type="button"
        onclick={toggleFullscreen}
        title={t("study.fullscreen")}
        class="hidden rounded-xl border border-line bg-surface p-1.5 text-muted hover:text-ink sm:inline-flex"
      >
        {#if isFullscreen}
          <Minimize2 class="h-3.5 w-3.5" />
        {:else}
          <Maximize2 class="h-3.5 w-3.5" />
        {/if}
      </button>

      <button
        type="button"
        onclick={() => (showShortcuts = true)}
        title="?"
        class="rounded-xl border border-line bg-surface p-1.5 text-muted hover:text-ink"
      >
        <HelpCircle class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>

  <!-- Mobile compact progress -->
  {#if !loading && currentCard}
    <div class="flex items-center gap-3 sm:hidden">
      <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
        <div
          class="h-full rounded-full bg-primary transition-all"
          style={`width: ${progressPct}%`}
        ></div>
      </div>
      <span class="font-mono text-[11px] font-semibold text-muted">
        {currentIndex + 1}/{queue.length}
      </span>
    </div>
  {/if}

  {#if loading}
    <div
      class="flex min-h-[340px] items-center justify-center rounded-3xl border border-line bg-surface text-sm text-muted shadow-card"
    >
      {t("study.loadingQueue")}
    </div>
  {:else if !currentCard}
    <div
      class="flex flex-col items-center justify-center rounded-3xl border border-line bg-surface px-6 py-16 text-center shadow-card"
    >
      {#if appearance.mascotEnabled}
        <div class="mb-3 flex flex-col items-center gap-2">
          <MascotAvatar
            species={appearance.mascotSpecies}
            mood="celebrating"
            stage={computeMascotStage(matureCards).stage}
            size="lg"
            ariaLabel={resolveMascotName(appearance.mascotName)}
          />
          <span class="rounded-full bg-teal-soft px-3 py-1 text-xs font-semibold text-teal">
            {t("mascot.sessionDone", { name: resolveMascotName(appearance.mascotName) })}
          </span>
        </div>
      {:else}
        <div class="mb-4 rounded-2xl bg-teal-soft p-4 text-teal">
          <CheckCircle2 class="h-10 w-10" />
        </div>
      {/if}
      <h3 class="text-xl font-bold text-ink">{t("study.doneTitle")}</h3>
      <p class="mt-2 text-sm text-muted">
        {t("study.doneDesc", { count: completedCount, name: deck.name })}
      </p>
      <div class="mt-6 flex flex-wrap justify-center gap-3">
        {#if hardWords.length > 0}
          <button
            type="button"
            onclick={() => (showAiPractice = true)}
            class="inline-flex items-center gap-2 rounded-xl border border-violet/30 bg-violet-soft px-4 py-2.5 text-sm font-semibold text-violet hover:opacity-90"
          >
            <Sparkles class="h-4 w-4" />
            {t("study.aiPracticeBtn", { count: hardWords.length })}
          </button>
        {/if}
        <button
          type="button"
          onclick={onExit}
          class="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
        >
          {t("study.backToDecks")}
        </button>
      </div>
    </div>
  {:else}
    {#key currentCard.card.id}
      {@const plainSample = currentCard.note.exampleSentence
        ? stripHtmlToText(currentCard.note.exampleSentence)
        : ""}
      {#if studyMode === "listening"}
        <DictationPanel
          targetText={plainSample || currentCard.note.word}
          onPlay={() => speakText(plainSample || currentCard.note.word)}
          onChecked={() => (revealed = true)}
        />
      {:else}
        <FlashcardView
          note={currentCard.note}
          card={currentCard.card}
          {revealed}
          {studyMode}
          onSpeak={speakText}
          onToggleStar={handleToggleStar}
          onReveal={() => (revealed = true)}
        />
      {/if}

      {#if !revealed && studyMode !== "listening"}
        <button
          type="button"
          onclick={() => (revealed = true)}
          class="w-full rounded-2xl bg-primary py-3.5 text-sm font-bold text-primary-fg shadow-card transition hover:bg-primary-hover"
        >
          {t("study.showAnswer")}
          <span class="ml-2 rounded-md bg-white/20 px-2 py-0.5 font-mono text-xs">Space</span>
        </button>
      {:else}
        <ShadowingBar
          onPlaySample={() => speakText(plainSample || currentCard.note.word)}
          sampleText={plainSample || currentCard.note.word}
          getSampleAudioBlob={() => {
            if (!currentCard) return Promise.resolve(null);
            const target = plainSample || currentCard.note.word;
            const audioPath =
              target === currentCard.note.word ? currentCard.note.audioPath : undefined;
            return fetchSampleAudioBlob(target, audioPath);
          }}
          onSpeedChange={(spd) => {
            audioSpeed = spd < 1 ? 0.8 : spd > 1 ? 1.2 : 1.0;
          }}
        />
        <RatingBar intervals={currentCard.intervals} {submitting} onRate={handleRate} />
      {/if}
    {/key}

    <p class="text-center text-[11px] text-muted">
      {t("study.shortcuts")}
    </p>
  {/if}
</div>

{#if showShortcuts}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) showShortcuts = false;
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-popover"
    >
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-bold text-ink">{t("study.shortcutsTitle")}</h3>
        <button
          type="button"
          onclick={() => (showShortcuts = false)}
          class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
      <div class="space-y-2 text-xs">
        {#each [{ k: "Space / Enter", v: t("study.showAnswer") }, { k: "1 / 2 / 3 / 4", v: `${t("study.again")} / ${t("study.hard")} / ${t("study.good")} / ${t("study.easy")}` }, { k: "R", v: t("study.speakWord") }, { k: "S", v: t("study.starWord") }, { k: "E", v: t("common.edit") }, { k: "F", v: t("study.fullscreen") }, { k: "Ctrl+Z", v: t("study.undo") }, { k: "Esc", v: t("study.exitFocus") }] as row (row.k)}
          <div class="flex items-center justify-between rounded-xl bg-subtle px-3 py-2">
            <span class="text-ink">{row.v}</span>
            <kbd
              class="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-semibold text-primary"
            >
              {row.k}
            </kbd>
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<AiPracticeModal
  open={showAiPractice}
  targetWords={hardWords}
  onClose={() => (showAiPractice = false)}
/>

{#if editingNote}
  <NoteFormModal
    open={true}
    deckId={deck.id}
    deckName={deck.name}
    editNote={editingNote}
    onClose={() => (editingNote = null)}
    onSaved={handleNoteUpdated}
  />
{/if}
