<script lang="ts">
  import { Flame, RotateCcw, Trophy, Volume2 } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { playWordAudio, type AudioSpeed } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { Note } from "$lib/shared/types";
  import {
    buildQuizQuestion,
    saveBestScore,
    shuffleArray,
    type QuizOption,
    type QuizQuestion,
  } from "./gameEngine";

  interface Props {
    notes: Note[];
    mode: "quiz" | "audio";
    onScoreUpdated: () => void;
  }

  let { notes, mode, onScoreUpdated }: Props = $props();

  const DURATION_SEC = 45;

  let timeLeft = $state(DURATION_SEC);
  let score = $state(0);
  let combo = $state(0);
  let maxCombo = $state(0);
  let answered = $state(0);
  let correctCount = $state(0);
  let question = $state<QuizQuestion | null>(null);
  let pickedId = $state<string | null>(null);
  let direction = $state<"en-to-vi" | "vi-to-en">("en-to-vi");
  let audioSpeed = $state<AudioSpeed>(1.0);
  let mistakes = $state<Note[]>([]);
  let finished = $state(false);
  let bestScore = $state<number | null>(null);
  let targetSource: Note[] = [];
  let queue: Note[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  let advanceTimer: ReturnType<typeof setTimeout> | null = null;

  function speakTarget(word: string) {
    void playWordAudio(word, word, audioSpeed);
  }

  function nextQuestion() {
    pickedId = null;
    if (queue.length === 0) {
      queue = shuffleArray(targetSource.length > 0 ? targetSource : notes);
    }
    const target = queue.pop();
    if (!target) return;
    const effectiveDir = mode === "audio" ? "vi-to-en" : direction;
    question = buildQuizQuestion(target, notes, effectiveDir);
    if (mode === "audio") {
      speakTarget(target.word);
    }
  }

  function startGame(customTargets?: Note[]) {
    if (timer) clearInterval(timer);
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    targetSource = customTargets && customTargets.length > 0 ? customTargets : notes;
    timeLeft = DURATION_SEC;
    score = 0;
    combo = 0;
    maxCombo = 0;
    answered = 0;
    correctCount = 0;
    mistakes = [];
    finished = false;
    queue = shuffleArray(targetSource);
    nextQuestion();

    timer = setInterval(() => {
      if (timeLeft <= 1) {
        timeLeft = 0;
        if (timer) clearInterval(timer);
        finished = true;
        bestScore = saveBestScore(mode, score, false);
        onScoreUpdated();
      } else {
        timeLeft -= 1;
      }
    }, 1000);
  }

  function chooseOption(opt: QuizOption) {
    if (finished || pickedId !== null || !question) return;
    pickedId = opt.id;
    answered += 1;

    if (opt.isCorrect) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      correctCount += 1;
      score += 10 * Math.min(4, combo);
    } else {
      combo = 0;
      const missed = question.note;
      if (!mistakes.some((m) => m.id === missed.id)) {
        mistakes = [...mistakes, missed];
      }
    }

    if (advanceTimer) clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      if (!finished) nextQuestion();
    }, 450);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (finished || !question || pickedId !== null) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (mode === "audio" && e.key.toLowerCase() === "r") {
      e.preventDefault();
      speakTarget(question.note.word);
      return;
    }
    const idx = ["1", "2", "3", "4"].indexOf(e.key);
    if (idx >= 0 && question.options[idx]) {
      e.preventDefault();
      chooseOption(question.options[idx]);
    }
  }

  onMount(() => startGame());
  onDestroy(() => {
    if (timer) clearInterval(timer);
    if (advanceTimer) clearTimeout(advanceTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="space-y-4">
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs shadow-card"
  >
    <div class="flex items-center gap-4">
      <span class="font-mono text-sm font-bold {timeLeft <= 10 ? 'text-coral' : 'text-primary'}">
        {timeLeft}s
      </span>
      <span class="text-muted">
        {t("games.scoreLabel")} <strong class="text-ink">{score}</strong>
      </span>
      {#if combo >= 2}
        <span
          class="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2 py-0.5 font-bold text-amber"
        >
          <Flame class="h-3.5 w-3.5" />
          x{Math.min(4, combo)}
        </span>
      {/if}
    </div>
    <div class="flex items-center gap-2">
      {#if mode === "audio"}
        <div class="flex rounded-xl border border-line bg-subtle p-0.5 text-[11px]">
          {#each [0.8, 1.0] as const as spd (spd)}
            <button
              type="button"
              onclick={() => (audioSpeed = spd)}
              class="rounded-lg px-2 py-1 font-mono font-semibold transition {audioSpeed === spd
                ? 'bg-primary text-primary-fg'
                : 'text-muted hover:text-ink'}"
            >
              {spd}x
            </button>
          {/each}
        </div>
      {:else}
        <button
          type="button"
          onclick={() => {
            direction = direction === "en-to-vi" ? "vi-to-en" : "en-to-vi";
            startGame();
          }}
          class="rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-soft"
        >
          {direction === "en-to-vi" ? "EN → VI" : "VI → EN"}
        </button>
      {/if}
      <button
        type="button"
        onclick={() => startGame()}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
      >
        <RotateCcw class="h-3.5 w-3.5" />
        {t("games.playAgain")}
      </button>
    </div>
  </div>

  <div class="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
    <div
      class="h-full rounded-full transition-all duration-500 {timeLeft <= 10
        ? 'bg-coral'
        : 'bg-primary'}"
      style="width: {(timeLeft / DURATION_SEC) * 100}%"
    ></div>
  </div>

  {#if finished}
    <div
      class="space-y-4 rounded-2xl border border-primary/25 bg-primary-soft/40 p-6 text-center shadow-card"
    >
      <Trophy class="mx-auto h-10 w-10 text-amber" />
      <div>
        <h3 class="text-xl font-extrabold text-ink">{t("games.scorePoints", { score })}</h3>
        <p class="mt-1 text-xs text-muted">
          {t("games.correctOf", { correct: correctCount, total: answered })} · Max Combo x{Math.max(
            1,
            Math.min(4, maxCombo),
          )}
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
            onclick={() => startGame(mistakes)}
            class="rounded-xl border border-amber/30 bg-amber-soft px-4 py-2.5 text-xs font-semibold text-amber hover:opacity-90"
          >
            {t("games.reviewMistakes", { count: mistakes.length })}
          </button>
        {/if}
        <button
          type="button"
          onclick={() => startGame()}
          class="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
        >
          {t("games.playAgain")}
        </button>
      </div>
    </div>
  {:else if question}
    <div class="rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
      {#if mode === "audio"}
        <p class="mb-3 text-xs text-muted">{t("games.listenChoose")}</p>
        <button
          type="button"
          onclick={() => speakTarget(question!.note.word)}
          class="mx-auto inline-flex items-center gap-2 rounded-2xl bg-primary px-5 py-3 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
        >
          <Volume2 class="h-5 w-5" />
          {t("games.listenAgain")}
        </button>
        {#if question.note.ipa}
          <p class="mt-2 font-mono text-xs text-primary">{question.note.ipa}</p>
        {/if}
      {:else}
        <p class="mb-2 text-xs text-muted">{t("games.chooseMeaning")}</p>
        <h3 class="text-2xl font-extrabold text-ink">{question.prompt}</h3>
        {#if question.subPrompt}
          <p class="mt-1 font-mono text-xs text-primary">{question.subPrompt}</p>
        {/if}
      {/if}
    </div>

    <div class="grid gap-2.5 sm:grid-cols-2">
      {#each question.options as opt, idx (opt.id)}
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
          <span class="line-clamp-2 flex-1">{opt.label}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
