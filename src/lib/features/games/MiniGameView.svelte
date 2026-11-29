<script lang="ts">
  import {
    ArrowLeft,
    BookOpenCheck,
    Gamepad2,
    Headphones,
    Puzzle,
    Sparkles,
    Zap,
  } from "@lucide/svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { DeckWithStats, Note } from "$lib/shared/types";
  import ClozeGame from "./ClozeGame.svelte";
  import { buildClozeQuestion, loadBestScores, type GameModeId } from "./gameEngine";
  import MatchPairsGame from "./MatchPairsGame.svelte";
  import SpeedQuizGame from "./SpeedQuizGame.svelte";
  import WordScrambleGame from "./WordScrambleGame.svelte";

  interface Props {
    decks: DeckWithStats[];
  }

  let { decks }: Props = $props();

  let selectedDeckId = $state("__ALL__");
  let notes = $state<Note[]>([]);
  let loadingNotes = $state(false);
  let activeMode = $state<GameModeId | null>(null);
  let bestScores = $state<Record<string, number>>(loadBestScores());

  const deckOptions = $derived([
    { value: "__ALL__", label: t("common.allDecks") },
    { value: "__RECENT__", label: t("games.recent20") },
    ...decks.map((d) => ({ value: d.id, label: `${d.name} (${d.totalCards})` })),
  ]);

  const validNotes = $derived(notes.filter((n) => n.word.trim() && n.meaning.trim()));
  const clozeEligible = $derived(
    validNotes.filter((n) => buildClozeQuestion(n, validNotes) !== null),
  );
  const scrambleEligible = $derived(
    validNotes.filter((n) => {
      const w = n.word.trim();
      return w.length >= 3 && w.length <= 18 && !w.includes(" ");
    }),
  );

  async function loadNotes() {
    if (decks.length === 0) {
      notes = [];
      return;
    }
    loadingNotes = true;
    try {
      if (selectedDeckId === "__ALL__" || selectedDeckId === "__RECENT__") {
        const lists = await Promise.all(decks.map((d) => notesApi.listByDeck(d.id)));
        const all = lists.flat();
        if (selectedDeckId === "__RECENT__") {
          all.sort((a, b) => b.createdAt - a.createdAt);
          notes = all.slice(0, 20);
        } else {
          notes = all;
        }
      } else {
        notes = await notesApi.listByDeck(selectedDeckId);
      }
    } finally {
      loadingNotes = false;
    }
  }

  $effect(() => {
    void selectedDeckId;
    void decks.length;
    void loadNotes();
  });

  function refreshScores() {
    bestScores = loadBestScores();
  }
</script>

<div class="w-full space-y-5">
  {#if activeMode}
    <div class="flex items-center justify-between">
      <button
        type="button"
        onclick={() => (activeMode = null)}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-xs hover:bg-subtle"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        {t("games.chooseOther")}
      </button>
      <span class="text-xs text-muted">
        {t("games.sourceCount", { count: validNotes.length })}
      </span>
    </div>

    {#if activeMode === "match"}
      <MatchPairsGame notes={validNotes} onScoreUpdated={refreshScores} />
    {:else if activeMode === "cloze"}
      <ClozeGame notes={validNotes} onScoreUpdated={refreshScores} />
    {:else if activeMode === "scramble"}
      <WordScrambleGame notes={scrambleEligible} onScoreUpdated={refreshScores} />
    {:else}
      <SpeedQuizGame notes={validNotes} mode={activeMode} onScoreUpdated={refreshScores} />
    {/if}
  {:else}
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <div class="flex items-center gap-3">
        <div class="rounded-xl bg-primary-soft p-2.5 text-primary">
          <Gamepad2 class="h-5 w-5" />
        </div>
        <div>
          <h2 class="text-sm font-bold text-ink">{t("games.title")}</h2>
          <p class="text-xs text-muted">{t("games.subtitle")}</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Select options={deckOptions} bind:value={selectedDeckId} class="w-60" />
      </div>
    </div>

    {#if loadingNotes}
      <p class="py-10 text-center text-xs text-muted">{t("games.loadingWords")}</p>
    {:else if validNotes.length < 4}
      <div
        class="rounded-2xl border border-dashed border-line bg-surface py-12 text-center text-xs text-muted shadow-card"
      >
        {t("games.needMinWords", { count: validNotes.length })}
      </div>
    {:else}
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onclick={() => (activeMode = "match")}
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-elevated"
        >
          <div>
            <div class="mb-3 inline-flex rounded-xl bg-teal-soft p-2.5 text-teal">
              <Puzzle class="h-5 w-5" />
            </div>
            <h3 class="text-sm font-bold text-ink">{t("games.matchTitle")}</h3>
            <p class="mt-1 text-xs text-muted">{t("games.matchDesc")}</p>
          </div>
          <p class="mt-4 text-[11px] text-muted">
            {t("games.bestRecord")}
            <strong class="text-amber">
              {bestScores.match !== undefined ? `${(bestScores.match / 1000).toFixed(1)}s` : "—"}
            </strong>
          </p>
        </button>

        <button
          type="button"
          onclick={() => (activeMode = "quiz")}
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-elevated"
        >
          <div>
            <div class="mb-3 inline-flex rounded-xl bg-amber-soft p-2.5 text-amber">
              <Zap class="h-5 w-5" />
            </div>
            <h3 class="text-sm font-bold text-ink">{t("games.quizTitle")}</h3>
            <p class="mt-1 text-xs text-muted">{t("games.quizDesc")}</p>
          </div>
          <p class="mt-4 text-[11px] text-muted">
            {t("games.bestRecord")}
            <strong class="text-amber">
              {bestScores.quiz !== undefined
                ? t("games.scorePoints", { score: bestScores.quiz })
                : "—"}
            </strong>
          </p>
        </button>

        <button
          type="button"
          onclick={() => (activeMode = "audio")}
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-elevated"
        >
          <div>
            <div class="mb-3 inline-flex rounded-xl bg-sky-soft p-2.5 text-sky">
              <Headphones class="h-5 w-5" />
            </div>
            <h3 class="text-sm font-bold text-ink">{t("games.audioTitle")}</h3>
            <p class="mt-1 text-xs text-muted">{t("games.audioDesc")}</p>
          </div>
          <p class="mt-4 text-[11px] text-muted">
            {t("games.bestRecord")}
            <strong class="text-amber">
              {bestScores.audio !== undefined
                ? t("games.scorePoints", { score: bestScores.audio })
                : "—"}
            </strong>
          </p>
        </button>

        <button
          type="button"
          disabled={clozeEligible.length === 0}
          onclick={() => (activeMode = "cloze")}
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-elevated disabled:cursor-not-allowed disabled:opacity-45"
        >
          <div>
            <div class="mb-3 inline-flex rounded-xl bg-violet-soft p-2.5 text-violet">
              <BookOpenCheck class="h-5 w-5" />
            </div>
            <h3 class="text-sm font-bold text-ink">{t("games.clozeTitle")}</h3>
            <p class="mt-1 text-xs text-muted">
              {t("games.clozeDesc", { count: clozeEligible.length })}
            </p>
          </div>
          <p class="mt-4 text-[11px] text-muted">
            {t("games.bestRecord")}
            <strong class="text-amber">
              {bestScores.cloze !== undefined
                ? t("games.scorePoints", { score: bestScores.cloze })
                : "—"}
            </strong>
          </p>
        </button>

        <button
          type="button"
          disabled={scrambleEligible.length === 0}
          onclick={() => (activeMode = "scramble")}
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-elevated disabled:cursor-not-allowed disabled:opacity-45"
        >
          <div>
            <div class="mb-3 inline-flex rounded-xl bg-coral-soft p-2.5 text-coral">
              <Sparkles class="h-5 w-5" />
            </div>
            <h3 class="text-sm font-bold text-ink">{t("games.scrambleTitle")}</h3>
            <p class="mt-1 text-xs text-muted">
              {t("games.scrambleDesc", { count: scrambleEligible.length })}
            </p>
          </div>
          <p class="mt-4 text-[11px] text-muted">
            {t("games.bestRecord")}
            <strong class="text-amber">
              {bestScores.scramble !== undefined
                ? t("games.scorePoints", { score: bestScores.scramble })
                : "—"}
            </strong>
          </p>
        </button>
      </div>
    {/if}
  {/if}
</div>
