<script lang="ts">
  import { BookOpen, GraduationCap, Sparkles, X } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import { t, type TranslationKey } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import type { DictPackInfo, StarterDeckPreset } from "$lib/shared/types";

  interface Props {
    onCreated: () => void;
    onOpenDictPack: () => void;
    onClose: () => void;
  }

  let { onCreated, onOpenDictPack, onClose }: Props = $props();

  let loading = $state(true);
  let creatingId = $state<string | null>(null);
  let batchSize = $state<50 | 100 | 200>(100);
  let activeCategory = $state<"level" | "goal">("level");
  let packInfo = $state<DictPackInfo | null>(null);
  let presets = $state<StarterDeckPreset[]>([]);

  const visiblePresets = $derived(presets.filter((p) => p.category === activeCategory));

  function presetLabel(id: string): string {
    const key = `starter.preset.${id}` as TranslationKey;
    return t(key);
  }

  async function loadPresets() {
    loading = true;
    try {
      const [info, list] = await Promise.all([
        dictionaryApi.getPackInfo(),
        dictionaryApi.listStarterPresets(),
      ]);
      packInfo = info;
      presets = list;
    } catch (err) {
      toast.error(err);
    } finally {
      loading = false;
    }
  }

  async function handleCreate(preset: StarterDeckPreset) {
    if (creatingId) return;
    creatingId = preset.id;
    try {
      const name = presetLabel(preset.id);
      const report = await dictionaryApi.createStarterDeck(preset.id, name, batchSize);
      toast.success(
        t("starter.createdToast", {
          name: report.deckName,
          count: report.imported,
        }),
      );
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      creatingId = null;
    }
  }

  onMount(() => {
    void loadPresets();
  });
</script>

<div
  class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
  role="presentation"
  onclick={(e) => {
    if (e.target === e.currentTarget) onClose();
  }}
>
  <div
    class="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-modal"
  >
    <div class="flex items-center justify-between border-b border-line-subtle px-5 py-4">
      <div class="flex items-center gap-2.5">
        <span
          class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary"
        >
          <GraduationCap class="h-5 w-5" />
        </span>
        <div>
          <h3 class="text-sm font-bold text-ink">{t("starter.title")}</h3>
          <p class="text-[11px] text-muted">{t("starter.subtitle")}</p>
        </div>
      </div>
      <button
        type="button"
        onclick={onClose}
        class="rounded-xl p-1.5 text-muted hover:bg-subtle hover:text-ink"
      >
        <X class="h-4 w-4" />
      </button>
    </div>

    <div class="flex-1 space-y-4 overflow-y-auto p-5">
      {#if loading}
        <div class="py-10 text-center text-xs text-muted">{t("common.loading")}</div>
      {:else if !packInfo?.installed || packInfo.needsV2Upgrade || presets.length === 0}
        <div
          class="space-y-3 rounded-2xl border border-dashed border-amber/40 bg-amber-soft/40 p-5 text-center"
        >
          <Sparkles class="mx-auto h-7 w-7 text-amber" />
          <p class="text-xs leading-relaxed text-ink">{t("starter.needDictV2")}</p>
          <button
            type="button"
            onclick={() => {
              onClose();
              onOpenDictPack();
            }}
            class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
          >
            {t("dict.openPackManager")}
          </button>
        </div>
      {:else}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex rounded-xl border border-line bg-subtle p-1 text-xs">
            <button
              type="button"
              onclick={() => (activeCategory = "level")}
              class="rounded-lg px-3 py-1.5 font-semibold transition {activeCategory === 'level'
                ? 'bg-surface text-primary shadow-xs'
                : 'text-muted hover:text-ink'}"
            >
              {t("starter.tabLevel")}
            </button>
            <button
              type="button"
              onclick={() => (activeCategory = "goal")}
              class="rounded-lg px-3 py-1.5 font-semibold transition {activeCategory === 'goal'
                ? 'bg-surface text-primary shadow-xs'
                : 'text-muted hover:text-ink'}"
            >
              {t("starter.tabGoal")}
            </button>
          </div>

          <div class="flex items-center gap-1.5 text-xs">
            <span class="text-muted">{t("starter.batchSize")}</span>
            <div class="flex rounded-lg border border-line bg-subtle p-0.5 text-[11px]">
              {#each [50, 100, 200] as const as sz (sz)}
                <button
                  type="button"
                  onclick={() => (batchSize = sz)}
                  class="rounded px-2 py-0.5 font-mono font-semibold transition {batchSize === sz
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-muted hover:text-ink'}"
                >
                  {sz}
                </button>
              {/each}
            </div>
          </div>
        </div>

        <div class="grid gap-2.5 sm:grid-cols-2">
          {#each visiblePresets as preset (preset.id)}
            <div
              class="flex items-center justify-between gap-3 rounded-2xl border border-line bg-subtle/50 p-3.5 transition hover:border-primary/40"
            >
              <div class="min-w-0">
                <p class="truncate text-xs font-bold text-ink">{presetLabel(preset.id)}</p>
                <p class="mt-0.5 text-[11px] text-muted">
                  {t("starter.wordsAvailable", { count: preset.availableCount })}
                </p>
              </div>
              <button
                type="button"
                disabled={creatingId !== null}
                onclick={() => handleCreate(preset)}
                class="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg transition hover:bg-primary-hover disabled:opacity-50"
              >
                <BookOpen class="h-3.5 w-3.5" />
                {creatingId === preset.id ? t("starter.creating") : t("starter.createBtn")}
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
