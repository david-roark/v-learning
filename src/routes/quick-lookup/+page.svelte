<script lang="ts">
  import { Plus, Search, Volume2 } from "@lucide/svelte";
  import { listen } from "@tauri-apps/api/event";
  import { onMount } from "svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import { decksApi } from "$lib/features/decks/api";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import { playWordAudio } from "$lib/shared/audio";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { invokeCmd } from "$lib/shared/tauri";
  import { toast } from "$lib/shared/toast.svelte";
  import type { DeckWithStats, DictionaryEntry } from "$lib/shared/types";

  let query = $state("");
  let inputEl = $state<HTMLInputElement | null>(null);
  let entry = $state<DictionaryEntry | null>(null);
  let decks = $state<DeckWithStats[]>([]);
  let selectedDeckId = $state("");
  let loading = $state(false);

  async function handleLookup(e?: Event) {
    e?.preventDefault();
    if (!query.trim()) return;
    loading = true;
    try {
      entry = await dictionaryApi.lookup(query.trim());
    } catch (err) {
      entry = null;
      toast.error(err);
    } finally {
      loading = false;
    }
  }

  async function handleSaveToDeck() {
    if (!entry || !selectedDeckId) return;
    try {
      await notesApi.create({
        deckId: selectedDeckId,
        noteType: "vocab",
        word: entry.word,
        ipa: entry.ipa ?? undefined,
        meaning: entry.meaningVi ?? entry.meaningEn ?? entry.word,
        exampleSentence: entry.exampleSentence ?? undefined,
      });
      toast.success(`Đã lưu "${entry.word}" vào bộ thẻ!`);
    } catch (err) {
      toast.error(err);
    }
  }

  async function refreshOnOpen() {
    inputEl?.focus();
    decks = await decksApi.list();
    if (decks.length > 0 && !decks.some((d) => d.id === selectedDeckId)) {
      selectedDeckId = decks[0].id;
    }

    try {
      const clip = (await invokeCmd<string>("read_clipboard_text")).trim();
      if (clip && clip.length <= 80 && !clip.includes("\n") && clip !== query) {
        query = clip;
        await handleLookup();
      }
    } catch {
      // ignore clipboard errors
    }
  }

  onMount(() => {
    void refreshOnOpen();
    let unlisten: (() => void) | null = null;
    void listen("quick-lookup-opened", () => {
      void refreshOnOpen();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  });
</script>

<div class="flex min-h-screen flex-col justify-between bg-canvas p-5 text-ink">
  <div class="space-y-4">
    <form onsubmit={handleLookup} class="flex gap-2">
      <div class="relative flex-1">
        <Search class="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          bind:this={inputEl}
          type="text"
          bind:value={query}
          placeholder={t("dictionary.quickPlaceholder")}
          class="w-full rounded-xl border border-line bg-surface py-2.5 pr-3 pl-9 text-sm text-ink placeholder-subtle-ink shadow-xs focus:border-primary focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        class="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
      >
        {loading ? t("dictionary.quickSearching") : t("dictionary.quickLookupBtn")}
      </button>
    </form>

    {#if entry}
      <div class="space-y-2.5 rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-xl font-extrabold text-ink">{entry.word}</h2>
            <div class="flex items-center gap-2 text-xs text-muted">
              {#if entry.ipa}
                <span class="font-mono text-primary">{entry.ipa}</span>
              {/if}
              {#if entry.pos}
                <span class="rounded bg-subtle px-1.5 py-0.5">{entry.pos}</span>
              {/if}
            </div>
          </div>
          <button
            type="button"
            onclick={() => playWordAudio(entry!.word)}
            class="rounded-full bg-primary-soft p-2 text-primary hover:bg-primary hover:text-primary-fg"
          >
            <Volume2 class="h-4 w-4" />
          </button>
        </div>

        <p class="text-sm font-semibold text-teal">
          {entry.meaningVi ?? entry.meaningEn ?? t("reader.noMeaning")}
        </p>

        {#if entry.meaningVi && entry.meaningEn}
          <p class="text-xs text-muted">{entry.meaningEn}</p>
        {/if}

        {#if entry.exampleSentence}
          <p class="text-xs text-ink/85 italic">"{entry.exampleSentence}"</p>
        {/if}
      </div>
    {/if}
  </div>

  {#if entry}
    <div class="mt-4 space-y-2 border-t border-line pt-3">
      <div class="flex items-center gap-2">
        <Select
          options={decks.map((d) => ({ value: d.id, label: d.name }))}
          bind:value={selectedDeckId}
          placeholder={t("common.selectPlaceholder")}
          class="flex-1"
        />
        <button
          type="button"
          onclick={handleSaveToDeck}
          disabled={!selectedDeckId}
          class="inline-flex items-center gap-1.5 rounded-xl bg-teal px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
        >
          <Plus class="h-3.5 w-3.5" />
          {t("dictionary.quickSaveCard")}
        </button>
      </div>
    </div>
  {/if}
</div>
