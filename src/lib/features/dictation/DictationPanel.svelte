<script lang="ts">
  import { Check, RotateCcw, Volume2 } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { computeDictationDiff, type DictationResult } from "./diff";

  interface Props {
    targetText: string;
    onPlay: () => void;
    onChecked: () => void;
  }

  let { targetText, onPlay, onChecked }: Props = $props();

  let userInput = $state("");
  let result = $state<DictationResult | null>(null);

  function handleCheck(e: Event) {
    e.preventDefault();
    result = computeDictationDiff(targetText, userInput);
    onChecked();
  }

  function handleReset() {
    userInput = "";
    result = null;
  }
</script>

<div class="rounded-3xl border border-line bg-surface p-7 shadow-card sm:p-8">
  <div class="mb-5 flex items-center justify-between">
    <span
      class="rounded-full bg-primary-soft px-3 py-1 text-[11px] font-bold tracking-wider text-primary uppercase"
    >
      {t("study.dictationMode")}
    </span>
    <button
      type="button"
      onclick={onPlay}
      class="inline-flex items-center gap-2 rounded-xl border border-line bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary"
    >
      <Volume2 class="h-4 w-4" />
      {t("study.listenAgain")}
    </button>
  </div>

  <form onsubmit={handleCheck} class="space-y-4">
    <input
      type="text"
      bind:value={userInput}
      placeholder={t("study.dictationPlaceholder")}
      class="w-full rounded-2xl border border-line bg-subtle px-4 py-3.5 text-base text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
    />

    <div class="flex items-center justify-end gap-2">
      {#if result}
        <button
          type="button"
          onclick={handleReset}
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          {t("study.retry")}
        </button>
      {/if}
      <button
        type="submit"
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
      >
        <Check class="h-3.5 w-3.5" />
        {t("study.check")}
      </button>
    </div>
  </form>

  {#if result}
    <div class="mt-6 border-t border-line-subtle pt-5">
      <div class="mb-3 flex items-center justify-between text-xs">
        <span class="text-muted">{t("study.comparisonResult")}</span>
        <span class="font-bold {result.isExact ? 'text-teal' : 'text-amber'}">
          {t("study.accuracy", { pct: result.accuracy })}
        </span>
      </div>

      <div class="flex flex-wrap gap-2 rounded-2xl border border-line-subtle bg-subtle p-4 text-sm">
        {#each result.tokens as tok, idx (idx)}
          {#if tok.status === "correct"}
            <span class="rounded-lg bg-teal-soft px-2 py-1 font-medium text-teal">{tok.text}</span>
          {:else if tok.status === "wrong"}
            <span class="rounded-lg bg-coral-soft px-2 py-1 text-coral">
              <s class="opacity-70">{tok.text}</s> → <strong>{tok.expected}</strong>
            </span>
          {:else if tok.status === "missing"}
            <span class="rounded-lg bg-amber-soft px-2 py-1 text-amber">+{tok.text}</span>
          {:else}
            <span class="rounded-lg bg-surface px-2 py-1 text-muted line-through">{tok.text}</span>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</div>
