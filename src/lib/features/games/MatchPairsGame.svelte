<script lang="ts">
  import { Lightbulb, Pause, Play, RotateCcw, Trophy, Volume2 } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { playWordAudio } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { Note } from "$lib/shared/types";
  import { buildMatchRound, saveBestScore, type MatchRound } from "./gameEngine";

  interface Props {
    notes: Note[];
    onScoreUpdated: () => void;
  }

  let { notes, onScoreUpdated }: Props = $props();

  let round = $state<MatchRound>({ left: [], right: [] });
  let matchedIds = new SvelteSet<string>();
  let selectedLeftId = $state<string | null>(null);
  let selectedRightId = $state<string | null>(null);
  let wrongPair = $state<{ left: string; right: string } | null>(null);
  let hintPairId = $state<string | null>(null);
  let hintsLeft = $state(2);
  let paused = $state(false);
  let mistakes = $state<Note[]>([]);
  let wrongCount = $state(0);
  let elapsedMs = $state(0);
  let finished = $state(false);
  let bestTimeMs = $state<number | null>(null);
  let timer: ReturnType<typeof setInterval> | null = null;
  let wrongTimer: ReturnType<typeof setTimeout> | null = null;
  let hintTimer: ReturnType<typeof setTimeout> | null = null;
  let lastTickAt = 0;

  function startTimer() {
    if (timer) clearInterval(timer);
    lastTickAt = Date.now();
    timer = setInterval(() => {
      const now = Date.now();
      elapsedMs += now - lastTickAt;
      lastTickAt = now;
    }, 100);
  }

  function startRound(customNotes?: Note[]) {
    if (timer) clearInterval(timer);
    if (wrongTimer) clearTimeout(wrongTimer);
    if (hintTimer) clearTimeout(hintTimer);
    round = buildMatchRound(customNotes && customNotes.length >= 2 ? customNotes : notes, 6);
    matchedIds.clear();
    selectedLeftId = null;
    selectedRightId = null;
    wrongPair = null;
    hintPairId = null;
    hintsLeft = 2;
    paused = false;
    mistakes = [];
    wrongCount = 0;
    elapsedMs = 0;
    finished = false;
    startTimer();
  }

  function togglePause() {
    if (finished) return;
    if (paused) {
      paused = false;
      startTimer();
    } else {
      paused = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }
  }

  function triggerHint() {
    if (paused || finished || hintsLeft <= 0) return;
    const candidate = round.left.find((c) => !matchedIds.has(c.id));
    if (!candidate) return;
    hintsLeft -= 1;
    hintPairId = candidate.id;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      hintPairId = null;
    }, 1500);
  }

  function checkMatch() {
    if (!selectedLeftId || !selectedRightId) return;
    const leftId = selectedLeftId;
    const rightId = selectedRightId;

    if (leftId === rightId) {
      matchedIds.add(leftId);
      selectedLeftId = null;
      selectedRightId = null;
      if (hintPairId === leftId) hintPairId = null;

      if (matchedIds.size === round.left.length && round.left.length > 0) {
        if (timer) clearInterval(timer);
        finished = true;
        bestTimeMs = saveBestScore("match", elapsedMs, true);
        onScoreUpdated();
      }
    } else {
      wrongCount += 1;
      const missed = notes.find((n) => n.id === leftId);
      if (missed && !mistakes.some((m) => m.id === missed.id)) {
        mistakes = [...mistakes, missed];
      }
      wrongPair = { left: leftId, right: rightId };
      selectedLeftId = null;
      selectedRightId = null;
      if (wrongTimer) clearTimeout(wrongTimer);
      wrongTimer = setTimeout(() => {
        wrongTimer = null;
        wrongPair = null;
      }, 450);
    }
  }

  function pickLeft(id: string) {
    if (paused || matchedIds.has(id) || finished) return;
    selectedLeftId = selectedLeftId === id ? null : id;
    checkMatch();
  }

  function pickRight(id: string) {
    if (paused || matchedIds.has(id) || finished) return;
    selectedRightId = selectedRightId === id ? null : id;
    checkMatch();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === " " && !finished) {
      e.preventDefault();
      togglePause();
    }
  }

  onMount(() => startRound());
  onDestroy(() => {
    if (timer) clearInterval(timer);
    if (wrongTimer) clearTimeout(wrongTimer);
    if (hintTimer) clearTimeout(hintTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="space-y-4">
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs shadow-card"
  >
    <div class="flex items-center gap-4">
      <span class="font-mono text-sm font-bold text-primary">
        {(elapsedMs / 1000).toFixed(1)}s
      </span>
      <span class="text-muted">
        {t("games.matched")} <strong class="text-ink">{matchedIds.size}/{round.left.length}</strong>
      </span>
      <span class="text-muted">
        {t("games.wrong")} <strong class="text-coral">{wrongCount}</strong>
      </span>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        disabled={paused || finished || hintsLeft <= 0}
        onclick={triggerHint}
        class="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-amber hover:bg-amber-soft disabled:opacity-40"
      >
        <Lightbulb class="h-3.5 w-3.5" />
        {t("games.hint", { left: hintsLeft })}
      </button>
      <button
        type="button"
        disabled={finished}
        onclick={togglePause}
        class="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 disabled:opacity-40"
      >
        {#if paused}
          <Play class="h-3.5 w-3.5" />
          {t("games.resume")}
        {:else}
          <Pause class="h-3.5 w-3.5" />
          {t("games.pause")}
        {/if}
      </button>
      <button
        type="button"
        onclick={() => startRound()}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
      >
        <RotateCcw class="h-3.5 w-3.5" />
        {t("games.newRound")}
      </button>
    </div>
  </div>

  {#if finished}
    <div
      class="space-y-4 rounded-2xl border border-teal/30 bg-teal-soft/50 p-6 text-center shadow-card"
    >
      <Trophy class="mx-auto h-10 w-10 text-amber" />
      <div>
        <h3 class="text-lg font-extrabold text-ink">
          {t("games.finishedIn", { sec: (elapsedMs / 1000).toFixed(1) })}
        </h3>
        <p class="mt-1 text-xs text-muted">
          {t("games.wrongCount", { count: wrongCount })}
          {#if bestTimeMs !== null}
            · {t("games.bestTime")}
            <strong class="text-amber">{(bestTimeMs / 1000).toFixed(1)}s</strong>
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
        {#if mistakes.length >= 2}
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
  {:else if paused}
    <div
      class="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"
    >
      <p class="text-sm font-semibold text-muted">{t("games.pausedLabel")}</p>
      <button
        type="button"
        onclick={togglePause}
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
      >
        <Play class="h-3.5 w-3.5" />
        {t("games.resume")}
      </button>
    </div>
  {:else}
    <div class="grid gap-4 md:grid-cols-2">
      <div class="space-y-2">
        {#each round.left as card (card.id)}
          {@const isMatched = matchedIds.has(card.id)}
          {@const isSelected = selectedLeftId === card.id}
          {@const isWrong = wrongPair?.left === card.id}
          {@const isHint = hintPairId === card.id}
          <button
            type="button"
            disabled={isMatched}
            onclick={() => pickLeft(card.id)}
            class="flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left shadow-xs transition {isMatched
              ? 'border-teal/30 bg-teal-soft text-teal opacity-50'
              : isWrong
                ? 'border-coral bg-coral-soft text-coral'
                : isHint
                  ? 'border-amber bg-amber-soft text-amber ring-2 ring-amber/30'
                  : isSelected
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface text-ink hover:border-primary/40'}"
          >
            <div>
              <p class="text-sm font-bold">{card.text}</p>
              {#if card.subText}
                <p class="font-mono text-[11px] text-muted">{card.subText}</p>
              {/if}
            </div>
          </button>
        {/each}
      </div>

      <div class="space-y-2">
        {#each round.right as card (card.id)}
          {@const isMatched = matchedIds.has(card.id)}
          {@const isSelected = selectedRightId === card.id}
          {@const isWrong = wrongPair?.right === card.id}
          {@const isHint = hintPairId === card.id}
          <button
            type="button"
            disabled={isMatched}
            onclick={() => pickRight(card.id)}
            class="flex w-full items-center rounded-xl border px-4 py-3 text-left text-sm shadow-xs transition {isMatched
              ? 'border-teal/30 bg-teal-soft text-teal opacity-50'
              : isWrong
                ? 'border-coral bg-coral-soft text-coral'
                : isHint
                  ? 'border-amber bg-amber-soft text-amber ring-2 ring-amber/30'
                  : isSelected
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface text-ink hover:border-primary/40'}"
          >
            <span class="line-clamp-2">{card.text}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>
