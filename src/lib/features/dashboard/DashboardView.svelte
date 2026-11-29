<script lang="ts">
  import {
    ArrowRight,
    Award,
    BookA,
    BookOpenText,
    Clock,
    Flame,
    Gamepad2,
    Layers,
    Play,
    Plus,
    Target,
    Upload,
    Volume2,
  } from "@lucide/svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import { appearance } from "$lib/features/appearance/appearance.svelte";
  import MascotCard from "$lib/features/mascot/MascotCard.svelte";
  import type { NavTab } from "$lib/shared/components/Sidebar.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { AnalyticsSummary, DailyStats, DeckWithStats } from "$lib/shared/types";

  interface Props {
    decks: DeckWithStats[];
    stats: DailyStats;
    analytics: AnalyticsSummary | null;
    onStudyDeck: (deck: DeckWithStats) => void;
    onNavigate: (tab: NavTab) => void;
    onCreateDeck: () => void;
    onOpenImport: () => void;
  }

  let { decks, stats, analytics, onStudyDeck, onNavigate, onCreateDeck, onOpenImport }: Props =
    $props();

  const nextDeckToStudy = $derived.by(() => {
    const withDue = decks.filter((d) => d.dueCount + d.newCount > 0);
    if (withDue.length > 0) {
      return [...withDue].sort((a, b) => b.dueCount + b.newCount - (a.dueCount + a.newCount))[0];
    }
    return decks[0] ?? null;
  });

  const activeDecks = $derived(
    [...decks].sort((a, b) => b.dueCount + b.newCount - (a.dueCount + a.newCount)).slice(0, 4),
  );

  const estMinutes = $derived(Math.max(1, Math.ceil(stats.dueRemaining * 0.25)));
  const last7Days = $derived(analytics ? analytics.heatmap.slice(-7) : []);

  function formatDuration(ms: number): string {
    if (ms <= 0) return `0${t("common.mins")[0] ?? "m"}`;
    const mins = Math.round(ms / 60000);
    if (mins < 60) return `${mins} ${t("common.mins")}`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  }
</script>

<div class="space-y-6">
  <!-- Header -->
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        {t("dashboard.greeting")}
      </h1>
      <p class="mt-1 text-xs text-muted sm:text-sm">{t("dashboard.subtitle")}</p>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        onclick={onOpenImport}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink shadow-xs transition hover:border-primary/50 hover:bg-subtle"
      >
        <Upload class="h-3.5 w-3.5 text-primary" />
        {t("decks.bulkImport")}
      </button>
      <button
        type="button"
        onclick={onCreateDeck}
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-fg shadow-xs transition hover:bg-primary-hover"
      >
        <Plus class="h-3.5 w-3.5" />
        {t("decks.newDeck")}
      </button>
    </div>
  </div>

  <!-- Hero Row: Daily SRS Review + Consistency Streak -->
  <div class="grid gap-4 lg:grid-cols-3">
    <!-- Hero Card -->
    <div
      class="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary-hover p-6 text-primary-fg shadow-elevated lg:col-span-2"
    >
      <div class="flex items-start justify-between gap-4">
        <div>
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wider uppercase"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-300"></span>
            {t("dashboard.heroBadge")}
          </span>
          <h2 class="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("dashboard.heroTitle")}
          </h2>
          <p class="mt-1.5 max-w-md text-xs text-white/85 sm:text-sm">
            {#if stats.dueRemaining > 0}
              {t("dashboard.heroDue", { count: stats.dueRemaining })}
            {:else}
              {t("dashboard.heroEmpty")}
            {/if}
          </p>
        </div>

        <div
          class="hidden h-22 w-22 shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed border-white/35 bg-white/10 sm:flex"
        >
          <span class="text-2xl font-extrabold leading-none">{stats.dueRemaining}</span>
          <span class="mt-1 text-[9px] font-bold tracking-wider uppercase opacity-80">
            {t("decks.dueLabel")}
          </span>
        </div>
      </div>

      <div
        class="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4"
      >
        <div class="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <span class="block text-[10px] font-semibold tracking-wider uppercase opacity-75">
              {t("dashboard.estDuration")}
            </span>
            <span class="mt-0.5 block font-bold">
              {stats.dueRemaining > 0 ? t("dashboard.estMins", { mins: estMinutes }) : "0m"}
            </span>
          </div>
          {#if analytics}
            <div>
              <span class="block text-[10px] font-semibold tracking-wider uppercase opacity-75">
                {t("dashboard.retention")}
              </span>
              <span class="mt-0.5 block font-bold">{analytics.trueRetention}%</span>
            </div>
          {/if}
        </div>

        {#if nextDeckToStudy}
          <button
            type="button"
            onclick={() => onStudyDeck(nextDeckToStudy)}
            class="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-primary shadow-sm transition hover:bg-white/90"
          >
            <Play class="h-3.5 w-3.5 fill-current" />
            {t("dashboard.startReview")}
          </button>
        {:else}
          <button
            type="button"
            onclick={onCreateDeck}
            class="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-primary shadow-sm transition hover:bg-white/90"
          >
            <Plus class="h-3.5 w-3.5" />
            {t("dashboard.createFirstDeck")}
          </button>
        {/if}
      </div>
    </div>

    <!-- Consistency Streak Card -->
    <div
      class="flex flex-col justify-between rounded-3xl border border-line bg-surface p-5 shadow-card"
    >
      <div>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-xs font-semibold text-ink">
            <span
              class="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-soft text-amber"
            >
              <Flame class="h-4 w-4" />
            </span>
            {t("dashboard.streakTitle")}
          </div>
          <span class="rounded-full bg-subtle px-2.5 py-0.5 text-[10px] font-semibold text-muted">
            7D
          </span>
        </div>

        <p class="mt-3 text-3xl font-extrabold tracking-tight text-ink">
          {t("dashboard.streakDays", { count: analytics?.streakDays ?? 0 })}
        </p>
        <p class="mt-0.5 text-xs text-muted">{t("dashboard.streakNote")}</p>

        {#if last7Days.length > 0}
          <div class="mt-4 grid grid-cols-7 gap-1.5">
            {#each last7Days as day (day.date)}
              <div title={`${day.date}: ${day.count}`} class="flex flex-col items-center gap-1">
                <div
                  class="flex h-8 w-full items-center justify-center rounded-lg border text-[10px] font-bold {day.count >
                  0
                    ? 'border-teal/30 bg-teal-soft text-teal'
                    : 'border-line-subtle bg-subtle text-subtle-ink'}"
                >
                  {day.count > 0 ? "✓" : "·"}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <div class="mt-4 flex items-center justify-between border-t border-line-subtle pt-3 text-xs">
        <span class="text-muted">
          {t("dashboard.reviewedToday")}:
          <strong class="text-ink">{stats.reviewedToday}</strong>
        </span>
        <span class="text-muted">
          {t("dashboard.newToday")}:
          <strong class="text-sky">{stats.newLearnedToday}</strong>
        </span>
      </div>
    </div>
  </div>

  {#if appearance.mascotEnabled}
    <MascotCard {stats} {analytics} onCustomize={() => onNavigate("settings")} />
  {/if}

  <!-- KPI Strip -->
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
          {t("dashboard.kpiWords")}
        </span>
        <span
          class="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary"
        >
          <Layers class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2 text-2xl font-extrabold text-ink">{analytics?.totalNotes ?? 0}</p>
    </div>

    <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
          {t("dashboard.kpiRetention")}
        </span>
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-soft text-teal">
          <Target class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2 text-2xl font-extrabold text-teal">{analytics?.trueRetention ?? 0}%</p>
    </div>

    <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
          {t("dashboard.kpiMature")}
        </span>
        <span
          class="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-soft text-violet"
        >
          <Award class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2 text-2xl font-extrabold text-ink">{analytics?.matureCards ?? 0}</p>
    </div>

    <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
          {t("dashboard.kpiTime")}
        </span>
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-soft text-amber">
          <Clock class="h-4 w-4" />
        </span>
      </div>
      <p class="mt-2 text-2xl font-extrabold text-ink">
        {formatDuration(analytics?.studyMsToday ?? 0)}
      </p>
    </div>
  </div>

  <!-- Continue Learning + Productivity Tools -->
  <div class="grid gap-6 lg:grid-cols-3">
    <div class="space-y-3 lg:col-span-2">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-bold text-ink">{t("dashboard.continueLearning")}</h2>
        <button
          type="button"
          onclick={() => onNavigate("decks")}
          class="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          {t("dashboard.viewAllDecks")}
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>

      {#if activeDecks.length === 0}
        <div
          class="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-xs text-muted"
        >
          {t("decks.emptyDesc")}
        </div>
      {:else}
        <div class="space-y-2.5">
          {#each activeDecks as deck (deck.id)}
            {@const readyCount = deck.newCount + deck.dueCount}
            {@const learned = Math.max(0, deck.totalCards - deck.newCount)}
            {@const pct = deck.totalCards > 0 ? Math.round((learned / deck.totalCards) * 100) : 0}
            <div
              class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary/40"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <h3 class="truncate text-sm font-bold text-ink">{deck.name}</h3>
                  {#if readyCount > 0}
                    <span
                      class="shrink-0 rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber"
                    >
                      {t("search.dueBadge", { count: readyCount })}
                    </span>
                  {/if}
                </div>
                {#if deck.description}
                  <p class="mt-0.5 truncate text-xs text-muted">{deck.description}</p>
                {/if}
                <div class="mt-2.5 flex items-center gap-2">
                  <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                    <div
                      class="h-full rounded-full bg-primary transition-all"
                      style={`width: ${pct}%`}
                    ></div>
                  </div>
                  <span class="font-mono text-[11px] font-semibold text-muted">{pct}%</span>
                </div>
              </div>

              <button
                type="button"
                onclick={() => onStudyDeck(deck)}
                class="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition {readyCount >
                0
                  ? 'bg-primary text-primary-fg hover:bg-primary-hover'
                  : 'border border-line bg-subtle text-ink hover:bg-primary-soft hover:text-primary'}"
              >
                <Play class="h-3.5 w-3.5" />
                {readyCount > 0
                  ? t("decks.studyNow", { count: readyCount })
                  : t("decks.reviewedAll")}
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Quick Tools -->
    <div class="space-y-3">
      <h2 class="text-base font-bold text-ink">{t("dashboard.quickTools")}</h2>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-1">
        <button
          type="button"
          onclick={() => onNavigate("reader")}
          class="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition hover:border-primary/40 hover:shadow-elevated"
        >
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
          >
            <BookOpenText class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="text-xs font-bold text-ink">{t("dashboard.toolReader")}</p>
            <p class="mt-0.5 line-clamp-2 text-[11px] text-muted">
              {t("dashboard.toolReaderDesc")}
            </p>
          </div>
        </button>

        <button
          type="button"
          onclick={onOpenImport}
          class="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition hover:border-primary/40 hover:shadow-elevated"
        >
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-soft text-teal"
          >
            <Upload class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="text-xs font-bold text-ink">{t("dashboard.toolImport")}</p>
            <p class="mt-0.5 line-clamp-2 text-[11px] text-muted">
              {t("dashboard.toolImportDesc")}
            </p>
          </div>
        </button>

        <button
          type="button"
          onclick={() => onNavigate("dictionary")}
          class="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition hover:border-primary/40 hover:shadow-elevated"
        >
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-soft text-sky"
          >
            <BookA class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="text-xs font-bold text-ink">{t("dashboard.toolDictionary")}</p>
            <p class="mt-0.5 line-clamp-2 text-[11px] text-muted">
              {t("dashboard.toolDictionaryDesc")}
            </p>
          </div>
        </button>

        <button
          type="button"
          onclick={() => onNavigate("games")}
          class="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-card transition hover:border-primary/40 hover:shadow-elevated"
        >
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-soft text-violet"
          >
            <Gamepad2 class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="text-xs font-bold text-ink">{t("dashboard.toolGames")}</p>
            <p class="mt-0.5 line-clamp-2 text-[11px] text-muted">{t("dashboard.toolGamesDesc")}</p>
          </div>
        </button>
      </div>

      {#if analytics && analytics.leechWords.length > 0}
        <div class="space-y-2.5 rounded-2xl border border-line bg-surface p-4 shadow-card">
          <h3 class="text-xs font-bold tracking-wider text-muted uppercase">
            {t("dashboard.wordsToWatch")}
          </h3>
          <div class="space-y-2">
            {#each analytics.leechWords.slice(0, 4) as lw, idx (idx)}
              <div
                class="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-subtle px-3 py-2 text-xs"
              >
                <div class="min-w-0">
                  <p class="truncate font-bold text-ink">{lw.word}</p>
                  <p class="truncate text-[11px] text-muted">{lw.meaning}</p>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <span
                    class="rounded bg-coral-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-coral"
                  >
                    {t("dashboard.lapsesCount", { count: lw.lapses })}
                  </span>
                  <button
                    type="button"
                    onclick={() => playWordAudio(lw.word)}
                    class="rounded p-1 text-muted hover:text-primary"
                  >
                    <Volume2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>
