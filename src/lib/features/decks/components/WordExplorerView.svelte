<script lang="ts">
  import { Pencil, Search, Trash2, Volume2 } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { notesApi } from "$lib/features/card-editor/api";
  import NoteFormModal from "$lib/features/card-editor/components/NoteFormModal.svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { stripHtmlToText } from "$lib/shared/richText";
  import type { DeckWithStats, Note } from "$lib/shared/types";

  interface Props {
    decks: DeckWithStats[];
    onChanged: () => void;
  }

  let { decks, onChanged }: Props = $props();

  const PAGE_SIZE = 30;

  let allNotes = $state<Array<Note & { deckName: string }>>([]);
  let loading = $state(true);
  let searchQuery = $state("");
  let deckFilter = $state("__ALL__");
  let tagFilter = $state("__ALL__");
  let currentPage = $state(1);
  let editingNote = $state<(Note & { deckName: string }) | null>(null);

  const deckOptions = $derived([
    { value: "__ALL__", label: t("common.allDecks") },
    ...decks.map((d) => ({ value: d.id, label: d.name })),
  ]);

  const allTags = $derived.by(() => {
    const set = new SvelteSet<string>();
    for (const n of allNotes) {
      for (const tg of n.tags ?? []) {
        if (tg) set.add(tg);
      }
    }
    return [...set].sort();
  });

  const filtered = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNotes.filter((n) => {
      if (deckFilter !== "__ALL__" && n.deckId !== deckFilter) return false;
      if (tagFilter !== "__ALL__" && !(n.tags ?? []).includes(tagFilter)) return false;
      if (!q) return true;
      return (
        n.word.toLowerCase().includes(q) ||
        n.meaning.toLowerCase().includes(q) ||
        (n.exampleSentence?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const paged = $derived(filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE));

  $effect(() => {
    void searchQuery;
    void deckFilter;
    void tagFilter;
    currentPage = 1;
  });

  async function loadAll() {
    loading = true;
    try {
      const lists = await Promise.all(
        decks.map(async (d) => {
          const items = await notesApi.listByDeck(d.id);
          return items.map((n) => ({ ...n, deckName: d.name }));
        }),
      );
      allNotes = lists.flat().sort((a, b) => b.createdAt - a.createdAt);
    } finally {
      loading = false;
    }
  }

  async function handleDelete(id: string) {
    await notesApi.remove(id);
    allNotes = allNotes.filter((n) => n.id !== id);
    onChanged();
  }

  onMount(() => {
    void loadAll();
  });
</script>

<div class="space-y-4">
  <div class="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-card">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="relative min-w-52 flex-1">
        <Search class="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          type="text"
          bind:value={searchQuery}
          placeholder={t("notes.searchPlaceholder")}
          class="w-full rounded-xl border border-line bg-subtle py-2 pr-3 pl-8 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        />
      </div>
      <Select options={deckOptions} bind:value={deckFilter} class="w-48" />
      <span class="font-mono text-xs text-muted">
        {t("explorer.totalWords", { count: filtered.length })}
      </span>
    </div>

    {#if allTags.length > 0}
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          onclick={() => (tagFilter = "__ALL__")}
          class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {tagFilter ===
          '__ALL__'
            ? 'border-primary/40 bg-primary-soft text-primary'
            : 'border-line bg-subtle text-muted hover:text-ink'}"
        >
          {t("common.all")}
        </button>
        {#each allTags as tg (tg)}
          <button
            type="button"
            onclick={() => (tagFilter = tg)}
            class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {tagFilter ===
            tg
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-line bg-subtle text-muted hover:text-ink'}"
          >
            {tg === "starred" ? t("notes.starredFilter") : `#${tg}`}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  {#if loading}
    <p class="py-12 text-center text-xs text-muted">{t("common.loading")}</p>
  {:else if paged.length === 0}
    <div
      class="rounded-2xl border border-dashed border-line bg-surface py-12 text-center text-xs text-muted"
    >
      {t("explorer.empty")}
    </div>
  {:else}
    <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {#each paged as note (note.id)}
        <div
          class="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card"
        >
          <div>
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="truncate text-sm font-extrabold text-ink">{note.word}</h3>
                {#if note.ipa}
                  <p class="font-mono text-[11px] text-primary">{note.ipa}</p>
                {/if}
              </div>
              <button
                type="button"
                onclick={() => playWordAudio(note.word, undefined, 1.0, note.audioPath)}
                class="shrink-0 rounded-full bg-primary-soft p-1.5 text-primary hover:bg-primary hover:text-primary-fg"
              >
                <Volume2 class="h-3.5 w-3.5" />
              </button>
            </div>
            <p class="mt-2 text-xs font-semibold text-teal">{stripHtmlToText(note.meaning)}</p>
            {#if note.exampleSentence}
              <p class="mt-1 line-clamp-2 text-[11px] text-muted italic">
                "{stripHtmlToText(note.exampleSentence)}"
              </p>
            {/if}
          </div>

          <div class="mt-3 flex items-center justify-between border-t border-line-subtle pt-2.5">
            <span
              class="truncate rounded bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted"
            >
              {note.deckName}
            </span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                onclick={() => (editingNote = note)}
                class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onclick={() => handleDelete(note.id)}
                class="rounded-lg p-1 text-muted hover:bg-coral-soft hover:text-coral"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      {/each}
    </div>

    {#if totalPages > 1}
      <div class="flex items-center justify-between text-xs">
        <button
          type="button"
          disabled={currentPage === 1}
          onclick={() => (currentPage -= 1)}
          class="rounded-xl border border-line bg-surface px-3.5 py-1.5 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
        >
          {t("common.prev")}
        </button>
        <span class="font-mono text-muted">
          {t("common.pageOf", { page: currentPage, total: totalPages })}
        </span>
        <button
          type="button"
          disabled={currentPage === totalPages}
          onclick={() => (currentPage += 1)}
          class="rounded-xl border border-line bg-surface px-3.5 py-1.5 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
        >
          {t("common.next")}
        </button>
      </div>
    {/if}
  {/if}
</div>

{#if editingNote}
  <NoteFormModal
    open={true}
    deckId={editingNote.deckId}
    deckName={editingNote.deckName}
    editNote={editingNote}
    onClose={() => (editingNote = null)}
    onSaved={(updated) => {
      if (updated) {
        allNotes = allNotes.map((n) =>
          n.id === updated.id ? { ...updated, deckName: n.deckName } : n,
        );
      }
      editingNote = null;
      onChanged();
    }}
  />
{/if}
