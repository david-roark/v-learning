<script lang="ts">
  import { t, type TranslationKey } from "$lib/shared/i18n/i18n.svelte";
  import type { IntervalPreview, Rating } from "$lib/shared/types";

  interface Props {
    intervals: IntervalPreview;
    submitting: boolean;
    onRate: (rating: Rating) => void;
  }

  let { intervals, submitting, onRate }: Props = $props();

  const options: Array<{
    rating: Rating;
    labelKey: TranslationKey;
    key: string;
    classes: string;
    getInterval: (i: IntervalPreview) => string;
  }> = [
    {
      rating: 1,
      labelKey: "study.again",
      key: "1",
      classes: "bg-fsrs-again-bg border-fsrs-again-border text-fsrs-again-fg hover:brightness-95",
      getInterval: (i) => i.again,
    },
    {
      rating: 2,
      labelKey: "study.hard",
      key: "2",
      classes: "bg-fsrs-hard-bg border-fsrs-hard-border text-fsrs-hard-fg hover:brightness-95",
      getInterval: (i) => i.hard,
    },
    {
      rating: 3,
      labelKey: "study.good",
      key: "3",
      classes: "bg-fsrs-good-bg border-fsrs-good-border text-fsrs-good-fg hover:brightness-95",
      getInterval: (i) => i.good,
    },
    {
      rating: 4,
      labelKey: "study.easy",
      key: "4",
      classes: "bg-fsrs-easy-bg border-fsrs-easy-border text-fsrs-easy-fg hover:brightness-95",
      getInterval: (i) => i.easy,
    },
  ];
</script>

<div class="grid grid-cols-4 gap-2 sm:gap-3">
  {#each options as opt (opt.rating)}
    <button
      type="button"
      disabled={submitting}
      onclick={() => onRate(opt.rating)}
      class="flex flex-col items-center rounded-2xl border px-1.5 py-2.5 transition disabled:opacity-50 sm:px-3 sm:py-3 {opt.classes}"
    >
      <span class="text-[11px] font-semibold opacity-80 sm:text-xs"
        >{opt.getInterval(intervals)}</span
      >
      <span class="mt-0.5 text-xs font-bold sm:text-sm">{t(opt.labelKey)}</span>
      <span
        class="mt-1 hidden rounded border border-current/20 bg-surface/60 px-1.5 py-0.5 font-mono text-[10px] opacity-75 sm:inline"
      >
        {opt.key}
      </span>
    </button>
  {/each}
</div>
