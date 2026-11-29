<script lang="ts">
  import { Eye, EyeOff, Flame, RotateCcw, Trophy, Volume2 } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { playWordAudio, speakWithTts } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { Note } from "$lib/shared/types";
  import {
    buildClozeQuestion,
    saveBestScore,
    shuffleArray,
    type ClozeQuestion,
    type QuizOption,
  } from "./gameEngine";

  interface Props {
    notes: Note[];
    onScoreUpdated: () => void;
  }

  let { notes, onScoreUpdated }: Props = $props();

  let questions = $state<ClozeQuestion[]>([]);
  let currentIndex = $state(0);
  let score = $state(0);
  let combo = $state(0);
  let correctCount = $state(0);
  let pickedId = $state<string | null>(null);
  let showMeaningHint = $state(false);
  let mistakes = $state<Note[]>([]);
  let finished = $state(false);
  let bestScore = $state<number | null>(null);
  let advanceTimer: ReturnType<typeof setTimeout> | null = null;

  const currentQuestion = $derived(questions[currentIndex] ?? null);

  function startRound(targetPool: Note[] = notes) {
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    const built: ClozeQuestion[] = [];
    for (const n of shuffleArray(targetPool)) {
      const q = buildClozeQuestion(n, notes);
      if (q) built.push(q);
      if (built.length >= 10) break;
    }
    questions = built;
    currentIndex = 0;
    score = 0;
    combo = 0;
    correctCount = 0;
    pickedId = null;
    showMeaningHint = false;
    mistakes = [];
    finished = built.length === 0;
  }

  function chooseOption(opt: QuizOption) {
    if (finished || pickedId !== null || !currentQuestion) return;
    pickedId = opt.id;

    if (opt.isCorrect) {
      combo += 1;
      correctCount += 1;
      score += 15 * Math.min(3, combo);
    } else {
      combo = 0;
      const missed = currentQuestion.note;
      if (!mistakes.some((m) => m.id === missed.id)) {
        mistakes = [...mistakes, missed];
      }
    }

    if (advanceTimer) clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      if (currentIndex + 1 >= questions.length) {
        finished = true;
        bestScore = saveBestScore("cloze", score, false);
        onScoreUpdated();
      } else {
        currentIndex += 1;
        pickedId = null;
        showMeaningHint = false;
      }
    }, 550);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (finished || !currentQuestion || pickedId !== null) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const idx = ["1", "2", "3", "4"].indexOf(e.key);
    if (idx >= 0 && currentQuestion.options[idx]) {
      e.preventDefault();
      chooseOption(currentQuestion.options[idx]);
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
        {Math.min(currentIndex + 1, questions.length)}/{questions.length}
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
          {t("games.correctOf", { correct: correctCount, total: questions.length })}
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
  {:else if currentQuestion}
    <div class="space-y-3 rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
      <p class="text-xs text-muted">{t("games.clozePrompt")}</p>
      <p class="text-lg leading-relaxed font-semibold text-ink">
        {currentQuestion.maskedSentence}
      </p>

      <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
        {#if currentQuestion.note.exampleSentence}
          <button
            type="button"
            onclick={() => speakWithTts(currentQuestion!.note.exampleSentence ?? "")}
            class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-soft"
          >
            <Volume2 class="h-3.5 w-3.5" />
            {t("games.listenSentence")}
          </button>
        {/if}
        <button
          type="button"
          onclick={() => (showMeaningHint = !showMeaningHint)}
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
        >
          {#if showMeaningHint}
            <EyeOff class="h-3.5 w-3.5" />
            {t("games.hideHint")}
          {:else}
            <Eye class="h-3.5 w-3.5" />
            {t("games.showHint")}
          {/if}
        </button>
      </div>

      {#if showMeaningHint || pickedId !== null}
        <p class="text-xs font-semibold text-teal">{currentQuestion.note.meaning}</p>
      {/if}
    </div>

    <div class="grid gap-2.5 sm:grid-cols-2">
      {#each currentQuestion.options as opt, idx (opt.id)}
        {@const showResult = pickedId !== null}
        {@const isPicked = pickedId === opt.id}
        <button
          type="button"
          disabled={showResult}
          onclick={() => chooseOption(opt)}
          class="flex items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm shadow-xs transition {showResult
            ? opt.isCorrect
              ? 'border-teal bg-teal-soft font-semibold text-teal'
              : isPicked
                ? 'border-coral bg-coral-soft text-coral'
                : 'border-line bg-subtle text-muted opacity-60'
            : 'border-line bg-surface text-ink hover:border-primary/50 hover:bg-primary-soft/30'}"
        >
          <kbd
            class="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted"
          >
            {idx + 1}
          </kbd>
          <span class="flex-1">{opt.label}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
