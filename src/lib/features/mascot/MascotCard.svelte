<script lang="ts">
  import { Settings2 } from "@lucide/svelte";
  import { appearance } from "$lib/features/appearance/appearance.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { AnalyticsSummary, DailyStats } from "$lib/shared/types";
  import MascotAvatar from "./MascotAvatar.svelte";
  import {
    computeMascotMood,
    computeMascotStage,
    pickMascotMessageKey,
    resolveMascotName,
  } from "./engine";
  import type { MascotMood } from "./types";

  interface Props {
    stats: DailyStats;
    analytics: AnalyticsSummary | null;
    onCustomize: () => void;
  }

  let { stats, analytics, onCustomize }: Props = $props();

  let tapCount = $state(0);

  const mascotName = $derived(resolveMascotName(appearance.mascotName));
  const dailyGoal = $derived(Math.max(10, appearance.defaultNewCardsPerDay || 20));
  const matureCards = $derived(analytics?.matureCards ?? 0);
  const streakDays = $derived(analytics?.streakDays ?? 0);

  const stageInfo = $derived(computeMascotStage(matureCards));
  const mood = $derived(
    computeMascotMood({
      reviewedToday: stats.reviewedToday,
      dailyGoal,
      dueRemaining: stats.dueRemaining,
      streakDays,
      matureCards,
    }),
  );

  const moodBadgeClass = $derived.by(() => {
    const map: Record<MascotMood, string> = {
      sleepy: "bg-subtle text-muted",
      focused: "bg-primary-soft text-primary",
      celebrating: "bg-teal-soft text-teal",
      worried: "bg-amber-soft text-amber",
      zen: "bg-sky-soft text-sky",
    };
    return map[mood];
  });

  const message = $derived(
    t(pickMascotMessageKey(mood, tapCount), {
      name: mascotName,
      remaining: Math.max(0, dailyGoal - stats.reviewedToday),
      reviewed: stats.reviewedToday,
      streak: streakDays,
      due: stats.dueRemaining,
    }),
  );
</script>

<section
  class="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:p-5"
>
  <div class="flex items-center gap-3.5 sm:gap-4">
    <MascotAvatar
      species={appearance.mascotSpecies}
      {mood}
      stage={stageInfo.stage}
      size="md"
      ariaLabel={mascotName}
      onclick={() => (tapCount += 1)}
    />

    <div class="min-w-0 flex-1 sm:hidden">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="truncate text-sm font-extrabold text-ink">{mascotName}</span>
        <span class="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-bold text-primary">
          {t("mascot.levelLabel", { level: stageInfo.stage, title: t(stageInfo.titleKey) })}
        </span>
      </div>
      <span
        class="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold {moodBadgeClass}"
      >
        {t(`mascot.mood.${mood}`)}
      </span>
    </div>

    <button
      type="button"
      onclick={onCustomize}
      title={t("mascot.customize")}
      aria-label={t("mascot.customize")}
      class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-subtle text-muted transition hover:border-primary/40 hover:text-ink sm:hidden"
    >
      <Settings2 class="h-4 w-4" />
    </button>
  </div>

  <div class="min-w-0 flex-1 space-y-2.5">
    <div class="hidden flex-wrap items-center justify-between gap-2 sm:flex">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-extrabold text-ink">{mascotName}</span>
        <span class="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold text-primary">
          {t("mascot.levelLabel", { level: stageInfo.stage, title: t(stageInfo.titleKey) })}
        </span>
        <span class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold {moodBadgeClass}">
          {t(`mascot.mood.${mood}`)}
        </span>
      </div>

      <button
        type="button"
        onclick={onCustomize}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-primary/40 hover:text-ink"
      >
        <Settings2 class="h-3.5 w-3.5" />
        {t("mascot.customize")}
      </button>
    </div>

    <div class="rounded-2xl border border-line-subtle bg-subtle/60 px-3.5 py-2.5">
      <p class="text-xs leading-relaxed font-medium text-ink sm:text-sm">{message}</p>
      <p class="mt-1 text-[10px] text-subtle-ink">{t("mascot.tapHint")}</p>
    </div>

    <div class="flex items-center gap-3">
      <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
        <div
          class="h-full rounded-full bg-primary transition-all duration-300"
          style="width: {stageInfo.progressPct}%"
        ></div>
      </div>
      <span class="shrink-0 text-[11px] font-semibold text-muted">
        {#if stageInfo.nextMature !== null}
          {t("mascot.nextStage", { current: matureCards, target: stageInfo.nextMature })}
        {:else}
          {t("mascot.maxStage")}
        {/if}
      </span>
    </div>
  </div>
</section>
