<script lang="ts">
  import { Send, Sparkles, X } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import { aiApi } from "./api";

  interface Props {
    open: boolean;
    targetWords: string[];
    onClose: () => void;
  }

  let { open, targetWords, onClose }: Props = $props();

  let userText = $state("");
  let feedback = $state("");
  let loading = $state(false);

  async function handleEvaluate(e: Event) {
    e.preventDefault();
    if (!userText.trim() || loading) return;
    loading = true;
    feedback = "";
    try {
      const res = await aiApi.evaluatePractice(targetWords, userText.trim());
      feedback = res.feedback;
    } catch (err) {
      toast.error(err);
    } finally {
      loading = false;
    }
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-popover"
    >
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <Sparkles class="h-4 w-4 text-violet" />
          <h2 class="text-base font-bold text-ink">{t("study.aiModalTitle")}</h2>
        </div>
        <button
          type="button"
          onclick={onClose}
          class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="mb-4">
        <p class="text-xs text-muted">{t("study.aiModalDesc")}</p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          {#each targetWords as w (w)}
            <span class="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
              {w}
            </span>
          {/each}
        </div>
      </div>

      <form onsubmit={handleEvaluate} class="space-y-3">
        <textarea
          rows="3"
          bind:value={userText}
          placeholder={t("study.aiModalPlaceholder")}
          class="w-full rounded-xl border border-line bg-subtle p-3 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        ></textarea>

        <div class="flex justify-end">
          <button
            type="submit"
            disabled={loading || !userText.trim()}
            class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
          >
            <Send class="h-3.5 w-3.5" />
            {loading ? t("study.aiEvaluating") : t("study.aiEvaluateBtn")}
          </button>
        </div>
      </form>

      {#if feedback}
        <div
          class="mt-4 max-h-60 overflow-y-auto rounded-xl border border-line-subtle bg-subtle p-4 text-xs leading-relaxed whitespace-pre-wrap text-ink"
        >
          {feedback}
        </div>
      {/if}
    </div>
  </div>
{/if}
