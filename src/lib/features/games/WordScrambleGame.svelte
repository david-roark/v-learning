<script lang="ts">
  import { Delete, Flame, Lightbulb, RotateCcw, Shuffle, Trophy, Volume2 } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { Note } from "$lib/shared/types";
  import { saveBestScore, scrambleLetters, shuffleArray } from "./gameEngine";

  interface Props {
    notes: Note[];
    onScoreUpdated: () => void;
  }

  let { notes, onScoreUpdated }: Props = $props();

  let queue = $state<Note[]>([]);
  let currentIndex = $state(0);
  let tiles = $state<Array<{ idx: number; ch: string; used: boolean }>>([]);
  let pickedIndices = $state<number[]>([]);
  let score = $state(0);
  let combo = $state(0);
  let correctCount = $state(0);
  let status = $state<"playing" | "correct" | "wrong">("playing");
  let mistakes = $state<Note[]>([]);
  let finished = $state(false);
  let bestScore = $state<number | null>(null);
  let advanceTimer: ReturnType<typeof setTimeout> | null = null;

  const currentNote = $derived(queue[currentIndex] ?? null);
  const targetChars = $derived(currentNote ? currentNote.word.trim().split("") : []);

  const maskedExample = $derived.by(() => {
    if (!currentNote?.exampleSentence) return "";
    const w = currentNote.word.trim();
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return currentNote.exampleSentence.replace(new RegExp(escaped, "gi"), "______");
  });

  function loadWord(note: Note) {
    const scrambled = scrambleLetters(note.word.trim());
    tiles = scrambled.map((ch, idx) => ({ idx, ch, used: false }));
    pickedIndices = [];
    status = "playing";
  }

  function startRound(targetPool: Note[] = notes) {
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    const chosen = shuffleArray(targetPool).slice(0, 10);
    queue = chosen;
    currentIndex = 0;
    score = 0;
    combo = 0;
    correctCount = 0;
    mistakes = [];
    finished = chosen.length === 0;
    if (chosen[0]) loadWord(chosen[0]);
  }

  function shuffleRemainingTiles() {
    if (status !== "playing") return;
    const unused = shuffleArray(tiles.filter((tl) => !tl.used));
    let uIdx = 0;
    tiles = tiles.map((tl) => {
      if (tl.used) return tl;
      const next = unused[uIdx++];
      return { ...tl, ch: next.ch };
    });
  }

  function resetCurrentWord() {
    if (status !== "playing") return;
    pickedIndices = [];
    tiles = tiles.map((tl) => ({ ...tl, used: false }));
  }

  function pickTile(tileIdx: number) {
    if (status !== "playing" || !currentNote || tiles[tileIdx]?.used) return;
    tiles = tiles.map((tl, i) => (i === tileIdx ? { ...tl, used: true } : tl));
    pickedIndices = [...pickedIndices, tileIdx];

    if (pickedIndices.length === currentNote.word.trim().length) {
      const attempt = pickedIndices.map((ti) => tiles[ti]?.ch ?? "").join("");
      if (attempt.toLowerCase() === currentNote.word.trim().toLowerCase()) {
        status = "correct";
        combo += 1;
        score += 20 * Math.min(3, combo);
        correctCount += 1;
        void playWordAudio(currentNote.word);
      } else {
        status = "wrong";
        combo = 0;
        if (!mistakes.some((m) => m.id === currentNote.id)) {
          mistakes = [...mistakes, currentNote];
        }
      }

      if (advanceTimer) clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => {
        advanceTimer = null;
        if (currentIndex + 1 >= queue.length) {
          finished = true;
          bestScore = saveBestScore("scramble", score, false);
          onScoreUpdated();
        } else {
          currentIndex += 1;
          loadWord(queue[currentIndex]);
        }
      }, 750);
    }
  }

  function undoLastTile() {
    if (status !== "playing" || pickedIndices.length === 0) return;
    const last = pickedIndices[pickedIndices.length - 1];
    pickedIndices = pickedIndices.slice(0, -1);
    tiles = tiles.map((tl, i) => (i === last ? { ...tl, used: false } : tl));
  }

  function hintNextLetter() {
    if (status !== "playing" || !currentNote) return;
    const targetChar = currentNote.word.trim()[pickedIndices.length]?.toLowerCase();
    if (!targetChar) return;
    const match = tiles.find((tl) => !tl.used && tl.ch.toLowerCase() === targetChar);
    if (match) pickTile(match.idx);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (finished || status !== "playing") return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      undoLastTile();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      shuffleRemainingTiles();
      return;
    }
    if (e.key.length === 1) {
      const ch = e.key.toLowerCase();
      const match = tiles.find((tl) => !tl.used && tl.ch.toLowerCase() === ch);
      if (match) {
        e.preventDefault();
        pickTile(match.idx);
      }
    }
  }

  onMount(() => startRound());
  onDestroy(() => {
    if (advanceTimer) clearTimeout(advanceTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="space-y-4">
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs shadow-card"
  >
    <div class="flex items-center gap-4">
      <span class="font-mono text-sm font-bold text-primary">
        {Math.min(currentIndex + 1, queue.length)}/{queue.length}
      </span>
      <span class="text-muted">
        {t("games.scoreLabel")} <strong class="text-ink">{score}</strong>
      </span>
      {#if combo >= 2}
        <span
          class="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2 py-0.5 font-bold text-amber"
        >
          <Flame class="h-3.5 w-3.5" />
          x{Math.min(3, combo)}
        </span>
      {/if}
    </div>
    <button
      type="button"
      onclick={() => startRound()}
      class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
    >
      <RotateCcw class="h-3.5 w-3.5" />
      {t("games.newRound")}
    </button>
  </div>

  {#if finished}
    <div
      class="space-y-4 rounded-2xl border border-primary/25 bg-primary-soft/40 p-6 text-center shadow-card"
    >
      <Trophy class="mx-auto h-10 w-10 text-amber" />
      <div>
        <h3 class="text-xl font-extrabold text-ink">{t("games.scorePoints", { score })}</h3>
        <p class="mt-1 text-xs text-muted">
          {t("games.correctOf", { correct: correctCount, total: queue.length })}
          {#if bestScore !== null}
            · {t("games.bestRecord")}
            <strong class="text-amber">{t("games.scorePoints", { score: bestScore })}</strong>
          {/if}
        </p>
      </div>

      {#if mistakes.length > 0}
        <div class="mx-auto max-w-md space-y-1.5 text-left">
          <p class="text-xs font-bold text-ink">{t("games.mistakesTitle")}</p>
          {#each mistakes as m (m.id)}
            <div
              class="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-xs"
            >
              <div>
                <span class="font-bold text-ink">{m.word}</span>
                <span class="ml-2 font-medium text-teal">{m.meaning}</span>
              </div>
              <button
                type="button"
                onclick={() => playWordAudio(m.word)}
                class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-primary"
              >
                <Volume2 class="h-3.5 w-3.5" />
              </button>
            </div>
          {/each}
        </div>
      {/if}

      <div class="flex flex-wrap justify-center gap-2">
        {#if mistakes.length > 0}
          <button
            type="button"
            onclick={() => startRound(mistakes)}
            class="rounded-xl border border-amber/30 bg-amber-soft px-4 py-2.5 text-xs font-semibold text-amber hover:opacity-90"
          >
            {t("games.reviewMistakes", { count: mistakes.length })}
          </button>
        {/if}
        <button
          type="button"
          onclick={() => startRound()}
          class="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
        >
          {t("games.nextRound")}
        </button>
      </div>
    </div>
  {:else if currentNote}
    <div class="space-y-5 rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
      <div>
        <p class="text-xs text-muted">{t("games.scramblePrompt")}</p>
        <h3 class="mt-2 text-lg font-bold text-teal">{currentNote.meaning}</h3>
        {#if currentNote.ipa}
          <p class="mt-1 font-mono text-xs text-primary">{currentNote.ipa}</p>
        {/if}
        {#if maskedExample}
          <p class="mx-auto mt-2 max-w-lg rounded-xl bg-subtle px-3 py-2 text-xs text-muted italic">
            "{maskedExample}"
          </p>
        {/if}
      </div>

      <!-- Individual Numbered Letter Slots -->
      <div class="flex flex-wrap justify-center gap-2">
        {#each targetChars as _, slotIdx (slotIdx)}
          {@const tileIdx = pickedIndices[slotIdx]}
          {@const ch = tileIdx !== undefined ? tiles[tileIdx]?.ch : ""}
          <div
            class="relative flex h-11 w-10 items-center justify-center rounded-xl border font-mono text-base font-extrabold uppercase transition {status ===
            'correct'
              ? 'border-teal bg-teal-soft text-teal'
              : status === 'wrong'
                ? 'border-coral bg-coral-soft text-coral'
                : ch
                  ? 'border-primary bg-primary text-primary-fg shadow-xs'
                  : 'border-dashed border-line bg-subtle text-subtle-ink'}"
          >
            {ch || "—"}
            <span class="absolute top-0.5 right-1 font-mono text-[8px] opacity-60">
              {slotIdx + 1}
            </span>
          </div>
        {/each}
      </div>

      {#if status === "wrong"}
        <p class="text-xs text-coral">
          {t("games.scrambleCorrectAnswer")}
          <strong class="font-mono">{currentNote.word}</strong>
        </p>
      {/if}

      <!-- Available Letter Tiles -->
      <div class="flex flex-wrap justify-center gap-2 pt-1">
        {#each tiles as tile (tile.idx)}
          <button
            type="button"
            disabled={tile.used || status !== "playing"}
            onclick={() => pickTile(tile.idx)}
            class="h-10 min-w-10 rounded-xl border px-3 font-mono text-sm font-bold uppercase shadow-xs transition {tile.used
              ? 'border-line-subtle bg-subtle text-subtle-ink opacity-35'
              : 'border-line bg-surface text-ink hover:border-primary hover:bg-primary-soft hover:text-primary'}"
          >
            {tile.ch}
          </button>
        {/each}
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs">
        <button
          type="button"
          onclick={undoLastTile}
          disabled={pickedIndices.length === 0 || status !== "playing"}
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
        >
          <Delete class="h-3.5 w-3.5" />
          {t("games.deleteLast")}
        </button>
        <button
          type="button"
          onclick={resetCurrentWord}
          disabled={pickedIndices.length === 0 || status !== "playing"}
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-muted hover:bg-subtle hover:text-ink disabled:opacity-40"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          {t("games.resetTiles")}
        </button>
        <button
          type="button"
          onclick={shuffleRemainingTiles}
          disabled={status !== "playing"}
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
        >
          <Shuffle class="h-3.5 w-3.5" />
          {t("games.shuffleTiles")}
        </button>
        <button
          type="button"
          onclick={hintNextLetter}
          disabled={status !== "playing"}
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-amber hover:bg-amber-soft disabled:opacity-40"
        >
          <Lightbulb class="h-3.5 w-3.5" />
          {t("games.showHint")}
        </button>
        <button
          type="button"
          onclick={() => playWordAudio(currentNote!.word)}
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-primary hover:bg-primary-soft"
        >
          <Volume2 class="h-3.5 w-3.5" />
          {t("games.listenWord")}
        </button>
      </div>
    </div>
  {/if}
</div>
