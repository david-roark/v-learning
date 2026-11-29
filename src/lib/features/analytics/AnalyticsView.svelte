<script lang="ts">
  import { AlertTriangle, Award, BookOpen, Clock, Flame, Target, Volume2 } from "@lucide/svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { AnalyticsSummary, DeckWithStats } from "$lib/shared/types";
  import { analyticsApi } from "./api";

  interface Props {
    decks?: DeckWithStats[];
  }

  let { decks = [] }: Props = $props();

  let selectedDeckId = $state("__ALL__");
  let summary = $state<AnalyticsSummary | null>(null);
  let loading = $state(true);

  const weekdayLabels = $derived([
    t("analytics.wd0"),
    t("analytics.wd1"),
    t("analytics.wd2"),
    t("analytics.wd3"),
    t("analytics.wd4"),
    t("analytics.wd5"),
    t("analytics.wd6"),
  ]);

  const deckOptions = $derived([
    { value: "__ALL__", label: t("common.allDecks") },
    ...decks.map((d) => ({ value: d.id, label: d.name })),
  ]);

  const maxForecast = $derived(
    summary ? Math.max(10, ...summary.forecast7d.map((d) => d.dueCount)) : 10,
  );
  const hasOverload = $derived(summary ? summary.forecast7d.some((d) => d.dueCount >= 100) : false);

  const maxHabitCell = $derived.by(() => {
    if (!summary) return 1;
    let m = 1;
    for (const row of summary.hourlyWeekdayHeatmap) {
      for (const c of row) {
        if (c > m) m = c;
      }
    }
    return m;
  });

  function heatColor(count: number): string {
    if (count === 0) return "bg-subtle";
    if (count < 5) return "bg-teal/25";
    if (count < 15) return "bg-teal/50";
    if (count < 30) return "bg-teal/75";
    return "bg-teal";
  }

  function habitColor(count: number, maxVal: number): string {
    if (count === 0) return "bg-subtle";
    const ratio = count / Math.max(1, maxVal);
    if (ratio < 0.25) return "bg-primary/25";
    if (ratio < 0.5) return "bg-primary/50";
    if (ratio < 0.75) return "bg-primary/75";
    return "bg-primary";
  }

  function formatDuration(ms: number): string {
    if (ms <= 0) return "0m";
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) return `${totalSec}s`;
    const mins = Math.floor(totalSec / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  }

  function pct(part: number, total: number): number {
    if (total <= 0) return 0;
    return Math.round((part / total) * 1000) / 10;
  }

  async function loadSummary(deckId: string) {
    loading = true;
    try {
      summary = await analyticsApi.getSummary(deckId);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void loadSummary(selectedDeckId);
  });
</script>

<div class="space-y-5">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        {t("analytics.title")}
      </h1>
      <p class="mt-1 text-xs text-muted sm:text-sm">{t("analytics.subtitle")}</p>
    </div>
    {#if decks.length > 0}
      <Select options={deckOptions} bind:value={selectedDeckId} class="w-60" />
    {/if}
  </div>

  {#if loading}
    <div class="py-12 text-center text-sm text-muted">{t("analytics.calculating")}</div>
  {:else if summary}
    <!-- KPI Cards -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div class="flex items-center gap-2 text-xs font-semibold text-muted">
          <BookOpen class="h-4 w-4 text-sky" />
          {t("analytics.totalVocab")}
        </div>
        <p class="mt-2 text-2xl font-extrabold text-ink">{summary.totalNotes}</p>
        <p class="mt-0.5 text-[11px] text-muted">
          {t("analytics.cardsAndReviews", {
            cards: summary.totalCards,
            reviews: summary.totalReviews,
          })}
        </p>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div class="flex items-center gap-2 text-xs font-semibold text-muted">
          <Target class="h-4 w-4 text-teal" />
          {t("analytics.retentionRate")}
        </div>
        <p class="mt-2 text-2xl font-extrabold text-teal">{summary.trueRetention}%</p>
        <p class="mt-0.5 text-[11px] text-coral">
          {t("analytics.forgetRate", { pct: summary.forgetRate })}
        </p>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div class="flex items-center gap-2 text-xs font-semibold text-muted">
          <Award class="h-4 w-4 text-primary" />
          {t("analytics.matureCards")}
        </div>
        <p class="mt-2 text-2xl font-extrabold text-primary">{summary.matureCards}</p>
        <p class="mt-0.5 text-[11px] text-muted">
          {t("analytics.pctOfTotal", { pct: pct(summary.matureCards, summary.totalCards) })}
        </p>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div class="flex items-center gap-2 text-xs font-semibold text-muted">
          <Flame class="h-4 w-4 text-amber" />
          {t("analytics.streak")}
        </div>
        <p class="mt-2 text-2xl font-extrabold text-ink">
          {summary.streakDays}
          {t("common.days")}
        </p>
        <p class="mt-0.5 text-[11px] text-muted">{t("analytics.streakSub")}</p>
      </div>

      <div
        class="col-span-2 rounded-2xl border border-line bg-surface p-4 shadow-card sm:col-span-1"
      >
        <div class="flex items-center gap-2 text-xs font-semibold text-muted">
          <Clock class="h-4 w-4 text-sky" />
          {t("analytics.studyTime")}
        </div>
        <p class="mt-2 text-2xl font-extrabold text-ink">{formatDuration(summary.studyMsToday)}</p>
        <p class="mt-0.5 text-[11px] text-muted">
          {t("analytics.studyTimeSub", {
            total: formatDuration(summary.totalStudyMs),
            avg: (summary.avgDurationMs / 1000).toFixed(1),
          })}
        </p>
      </div>
    </div>

    <!-- Card Maturity & Rating Distribution -->
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-bold text-ink">{t("analytics.maturityTitle")}</h3>
          <span class="text-xs text-muted">{summary.totalCards} {t("common.cards")}</span>
        </div>

        <div class="flex h-3 w-full overflow-hidden rounded-full bg-subtle">
          {#if summary.totalCards > 0}
            <div
              class="bg-teal"
              style={`width: ${(summary.matureCards / summary.totalCards) * 100}%`}
              title={t("analytics.stateMature")}
            ></div>
            <div
              class="bg-primary"
              style={`width: ${(summary.youngCards / summary.totalCards) * 100}%`}
              title={t("analytics.stateYoung")}
            ></div>
            <div
              class="bg-amber"
              style={`width: ${(summary.learningCards / summary.totalCards) * 100}%`}
              title={t("analytics.stateLearning")}
            ></div>
            <div
              class="bg-sky"
              style={`width: ${(summary.newCards / summary.totalCards) * 100}%`}
              title={t("analytics.stateNew")}
            ></div>
          {/if}
        </div>

        <div class="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
          <div class="rounded-xl bg-subtle p-2.5">
            <div class="flex items-center gap-1.5 text-muted">
              <span class="h-2 w-2 rounded-full bg-teal"></span>
              {t("analytics.stateMature")}
            </div>
            <p class="mt-1 font-mono text-base font-bold text-teal">{summary.matureCards}</p>
          </div>
          <div class="rounded-xl bg-subtle p-2.5">
            <div class="flex items-center gap-1.5 text-muted">
              <span class="h-2 w-2 rounded-full bg-primary"></span>
              {t("analytics.stateYoung")}
            </div>
            <p class="mt-1 font-mono text-base font-bold text-primary">{summary.youngCards}</p>
          </div>
          <div class="rounded-xl bg-subtle p-2.5">
            <div class="flex items-center gap-1.5 text-muted">
              <span class="h-2 w-2 rounded-full bg-amber"></span>
              {t("analytics.stateLearning")}
            </div>
            <p class="mt-1 font-mono text-base font-bold text-amber">{summary.learningCards}</p>
          </div>
          <div class="rounded-xl bg-subtle p-2.5">
            <div class="flex items-center gap-1.5 text-muted">
              <span class="h-2 w-2 rounded-full bg-sky"></span>
              {t("analytics.stateNew")}
            </div>
            <p class="mt-1 font-mono text-base font-bold text-sky">{summary.newCards}</p>
          </div>
        </div>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-bold text-ink">{t("analytics.ratingBreakdown")}</h3>
          <span class="text-xs text-muted">
            {t("analytics.reviewsCount", { count: summary.totalReviews })}
          </span>
        </div>

        <div class="space-y-2.5 text-xs">
          {#each [{ label: `1 · ${t("study.again")}`, count: summary.ratingCounts.again, bar: "bg-coral", text: "text-coral" }, { label: `2 · ${t("study.hard")}`, count: summary.ratingCounts.hard, bar: "bg-amber", text: "text-amber" }, { label: `3 · ${t("study.good")}`, count: summary.ratingCounts.good, bar: "bg-teal", text: "text-teal" }, { label: `4 · ${t("study.easy")}`, count: summary.ratingCounts.easy, bar: "bg-sky", text: "text-sky" }] as row (row.label)}
            {@const rowPct = pct(row.count, summary.totalReviews)}
            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <span class="font-medium text-ink">{row.label}</span>
                <span class="font-mono font-semibold {row.text}">{row.count} ({rowPct}%)</span>
              </div>
              <div class="h-2 w-full overflow-hidden rounded-full bg-subtle">
                <div class="h-full rounded-full {row.bar}" style={`width: ${rowPct}%`}></div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>

    <!-- 7x24 Study Habit Heatmap -->
    <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-ink">{t("analytics.habitTitle")}</h3>
          {#if summary.peakHour !== null && summary.peakWeekday !== null}
            <p class="mt-0.5 text-xs text-muted">
              {t("analytics.habitPeak", {
                hour: `${String(summary.peakHour).padStart(2, "0")}:00–${String(summary.peakHour).padStart(2, "0")}:59`,
                day: weekdayLabels[summary.peakWeekday] ?? "",
              })}
            </p>
          {:else}
            <p class="mt-0.5 text-xs text-muted">{t("analytics.habitEmpty")}</p>
          {/if}
        </div>

        <div class="flex items-center gap-1.5 text-[11px] text-muted">
          <span>{t("analytics.less")}</span>
          <span class="h-2.5 w-2.5 rounded-xs bg-subtle"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-primary/25"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-primary/50"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-primary/75"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-primary"></span>
          <span>{t("analytics.more")}</span>
        </div>
      </div>

      <div class="overflow-x-auto">
        <div class="min-w-[540px] space-y-1">
          <div
            class="grid grid-cols-[2rem_repeat(24,minmax(0,1fr))] gap-1 text-center text-[10px] text-muted"
          >
            <span></span>
            {#each Array.from({ length: 24 }, (_, h) => h) as hr (hr)}
              <span class="font-mono">{hr % 3 === 0 ? `${hr}h` : ""}</span>
            {/each}
          </div>

          {#each summary.hourlyWeekdayHeatmap as row, wdIdx (wdIdx)}
            <div class="grid grid-cols-[2rem_repeat(24,minmax(0,1fr))] items-center gap-1">
              <span class="text-[11px] font-medium text-muted">{weekdayLabels[wdIdx]}</span>
              {#each row as count, hr (hr)}
                <div
                  title={`${weekdayLabels[wdIdx]}, ${String(hr).padStart(2, "0")}:00: ${count}`}
                  class="aspect-square rounded-xs transition hover:ring-1 hover:ring-primary {habitColor(
                    count,
                    maxHabitCell,
                  )}"
                ></div>
              {/each}
            </div>
          {/each}
        </div>
      </div>
    </div>

    <!-- 180-day Heatmap -->
    <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div class="mb-3 flex items-center justify-between">
        <h3 class="text-sm font-bold text-ink">{t("analytics.heatmap180")}</h3>
        <div class="flex items-center gap-1.5 text-[11px] text-muted">
          <span>{t("analytics.less")}</span>
          <span class="h-2.5 w-2.5 rounded-xs bg-subtle"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-teal/25"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-teal/50"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-teal/75"></span>
          <span class="h-2.5 w-2.5 rounded-xs bg-teal"></span>
          <span>{t("analytics.more")}</span>
        </div>
      </div>

      <div class="grid grid-cols-15 gap-1.5 sm:grid-cols-30">
        {#each summary.heatmap as day (day.date)}
          <div
            title={`${day.date}: ${day.count}`}
            class="aspect-square rounded-xs transition hover:ring-1 hover:ring-teal {heatColor(
              day.count,
            )}"
          ></div>
        {/each}
      </div>
    </div>

    <!-- 14-day Workload Forecast + Leech Words -->
    <div class="grid gap-4 lg:grid-cols-3">
      <div class="rounded-2xl border border-line bg-surface p-5 shadow-card lg:col-span-2">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-ink">{t("analytics.forecast14")}</h3>
          {#if hasOverload}
            <span
              class="inline-flex items-center gap-1.5 rounded-lg bg-amber-soft px-2.5 py-1 text-xs font-semibold text-amber"
            >
              <AlertTriangle class="h-3.5 w-3.5" />
              {t("analytics.overloadWarn")}
            </span>
          {/if}
        </div>

        <div class="grid grid-cols-7 items-end gap-2 pt-2 sm:grid-cols-14">
          {#each summary.forecast7d as f, idx (f.date)}
            {@const heightPct = Math.max(6, Math.round((f.dueCount / maxForecast) * 100))}
            <div class="flex flex-col items-center gap-1.5">
              <span class="font-mono text-[11px] font-semibold text-ink">{f.dueCount}</span>
              <div class="flex h-24 w-full items-end justify-center rounded-xl bg-subtle p-1">
                <div
                  class="w-full rounded-md transition-all {idx === 0
                    ? 'bg-primary'
                    : 'bg-primary/50'}"
                  style={`height: ${f.dueCount === 0 ? 4 : heightPct}%`}
                ></div>
              </div>
              <span class="text-[10px] text-muted">
                {idx === 0 ? t("analytics.today") : f.date}
              </span>
            </div>
          {/each}
        </div>
      </div>

      <!-- Leech Words -->
      <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <h3 class="mb-3 text-sm font-bold text-ink">{t("analytics.leechTitle")}</h3>
        {#if summary.leechWords.length === 0}
          <p class="py-8 text-center text-xs text-muted">{t("analytics.leechEmpty")}</p>
        {:else}
          <div class="space-y-2">
            {#each summary.leechWords as lw, idx (idx)}
              <div
                class="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-subtle px-3 py-2 text-xs"
              >
                <div class="min-w-0">
                  <p class="truncate font-bold text-ink">{lw.word}</p>
                  <p class="truncate text-[11px] text-muted">{lw.meaning}</p>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <span
                    class="rounded-md bg-coral-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-coral"
                  >
                    {t("dashboard.lapsesCount", { count: lw.lapses })}
                  </span>
                  <button
                    type="button"
                    onclick={() => playWordAudio(lw.word)}
                    title={t("study.speakWord")}
                    class="rounded-lg p-1 text-muted hover:bg-surface hover:text-primary"
                  >
                    <Volume2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>
