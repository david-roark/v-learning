<script lang="ts">
  import {
    AlertTriangle,
    ArrowLeft,
    Download,
    Pencil,
    Play,
    Plus,
    Search,
    Trash2,
    Volume2,
  } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { notesApi } from "$lib/features/card-editor/api";
  import NoteFormModal from "$lib/features/card-editor/components/NoteFormModal.svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { loadNoteImage } from "$lib/shared/media";
  import { sanitizeRichHtml, stripHtmlToText } from "$lib/shared/richText";
  import type { DeckWithStats, Note } from "$lib/shared/types";

  interface Props {
    deck: DeckWithStats;
    onBack: () => void;
    onStudy: (deck: DeckWithStats) => void;
    onChanged: () => void;
  }

  let { deck, onBack, onStudy, onChanged }: Props = $props();

  const PAGE_SIZE = 25;

  let notes = $state<Note[]>([]);
  let loading = $state(true);
  let searchQuery = $state("");
  let activeTag = $state("__ALL__");
  let currentPage = $state(1);
  let selectedIds = new SvelteSet<string>();

  let selectedNote = $state<Note | null>(null);
  let selectedImageUrl = $state<string | null>(null);
  let editingNote = $state<Note | null>(null);
  let creatingNew = $state(false);
  let confirmDeleteNote = $state<Note | null>(null);
  let confirmBulkDelete = $state(false);

  $effect(() => {
    const path = selectedNote?.imagePath;
    let cancelled = false;
    selectedImageUrl = null;
    if (path) {
      void loadNoteImage(path).then((url) => {
        if (!cancelled) selectedImageUrl = url;
      });
    }
    return () => {
      cancelled = true;
    };
  });

  const allTags = $derived.by(() => {
    const set = new SvelteSet<string>();
    for (const n of notes) {
      for (const tg of n.tags ?? []) {
        if (tg) set.add(tg);
      }
    }
    return [...set].sort();
  });

  const filteredNotes = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (activeTag !== "__ALL__" && !(n.tags ?? []).includes(activeTag)) return false;
      if (!q) return true;
      return (
        n.word.toLowerCase().includes(q) ||
        n.meaning.toLowerCase().includes(q) ||
        (n.exampleSentence?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filteredNotes.length / PAGE_SIZE)));
  const pagedNotes = $derived(
    filteredNotes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
  );

  $effect(() => {
    void searchQuery;
    void activeTag;
    currentPage = 1;
  });

  async function loadNotes() {
    loading = true;
    try {
      notes = await notesApi.listByDeck(deck.id);
      if (notes.length > 0 && !selectedNote) {
        selectedNote = notes[0];
      }
    } finally {
      loading = false;
    }
  }

  function toggleSelect(id: string) {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
  }

  function toggleSelectAllPage() {
    const allSelected = pagedNotes.length > 0 && pagedNotes.every((n) => selectedIds.has(n.id));
    if (allSelected) {
      for (const n of pagedNotes) selectedIds.delete(n.id);
    } else {
      for (const n of pagedNotes) selectedIds.add(n.id);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteNote) return;
    const id = confirmDeleteNote.id;
    confirmDeleteNote = null;
    await notesApi.remove(id);
    selectedIds.delete(id);
    notes = notes.filter((n) => n.id !== id);
    if (selectedNote?.id === id) selectedNote = notes[0] ?? null;
    onChanged();
  }

  async function handleBulkDelete() {
    const ids = [...selectedIds];
    confirmBulkDelete = false;
    for (const id of ids) {
      await notesApi.remove(id);
    }
    selectedIds.clear();
    notes = notes.filter((n) => !ids.includes(n.id));
    if (selectedNote && ids.includes(selectedNote.id)) {
      selectedNote = notes[0] ?? null;
    }
    onChanged();
  }

  function handleExportCsv() {
    const esc = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const lines = ["word,meaning,ipa,example,collocations,tags"];
    for (const n of notes) {
      lines.push(
        [
          esc(n.word),
          esc(n.meaning),
          esc(n.ipa ?? ""),
          esc(n.exampleSentence ?? ""),
          esc((n.collocations ?? []).join(", ")),
          esc((n.tags ?? []).join(", ")),
        ].join(","),
      );
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${deck.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleNoteSaved(updated?: Note) {
    if (updated) {
      notes = notes.map((n) => (n.id === updated.id ? updated : n));
      if (selectedNote?.id === updated.id) selectedNote = updated;
    } else {
      void loadNotes();
    }
    editingNote = null;
    onChanged();
  }

  onMount(() => {
    loadNotes();
  });
</script>

<div class="space-y-4">
  <!-- Breadcrumb & Header -->
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div class="flex min-w-0 items-center gap-3">
      <button
        type="button"
        onclick={onBack}
        class="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink shadow-xs hover:bg-subtle"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        {t("common.back")}
      </button>
      <div class="min-w-0">
        <div class="flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <span class="shrink-0">{t("nav.decks")}</span>
          <span>/</span>
          <span class="truncate text-primary">{deck.name}</span>
        </div>
        <h1 class="truncate text-xl font-extrabold text-ink sm:text-2xl">
          {t("notes.managerTitle", { name: deck.name })}
        </h1>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onclick={handleExportCsv}
        disabled={notes.length === 0}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-40"
      >
        <Download class="h-3.5 w-3.5" />
        {t("notes.exportCsv")}
      </button>
      <button
        type="button"
        onclick={() => onStudy(deck)}
        class="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft px-3.5 py-2 text-xs font-semibold text-primary hover:opacity-90"
      >
        <Play class="h-3.5 w-3.5" />
        {t("decks.studyNow", { count: deck.newCount + deck.dueCount })}
      </button>
      <button
        type="button"
        onclick={() => (creatingNew = true)}
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
      >
        <Plus class="h-3.5 w-3.5" />
        {t("notes.addWord")}
      </button>
    </div>
  </div>

  <!-- Search + Tag Filters + Bulk Bar -->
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

      <span class="font-mono text-xs text-muted">
        {filteredNotes.length === notes.length
          ? t("notes.countAll", { count: notes.length })
          : t("notes.countFiltered", { shown: filteredNotes.length, total: notes.length })}
      </span>
    </div>

    {#if allTags.length > 0}
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          onclick={() => (activeTag = "__ALL__")}
          class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {activeTag ===
          '__ALL__'
            ? 'border-primary/40 bg-primary-soft text-primary'
            : 'border-line bg-subtle text-muted hover:text-ink'}"
        >
          {t("common.all")}
        </button>
        {#each allTags as tg (tg)}
          <button
            type="button"
            onclick={() => (activeTag = tg)}
            class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition {activeTag ===
            tg
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-line bg-subtle text-muted hover:text-ink'}"
          >
            {tg === "starred" ? t("notes.starredFilter") : `#${tg}`}
          </button>
        {/each}
      </div>
    {/if}

    {#if selectedIds.size > 0}
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary-soft px-3.5 py-2 text-xs"
      >
        <span class="font-bold text-primary">
          {t("common.selected", { count: selectedIds.size })}
        </span>
        <button
          type="button"
          onclick={() => (confirmBulkDelete = true)}
          class="inline-flex items-center gap-1.5 rounded-lg bg-coral px-3 py-1.5 font-semibold text-white hover:opacity-90"
        >
          <Trash2 class="h-3.5 w-3.5" />
          {t("notes.bulkDeleteBtn", { count: selectedIds.size })}
        </button>
      </div>
    {/if}
  </div>

  <!-- Split List + Inspector -->
  <div class="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
    <div
      class="min-w-0 space-y-2 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      {#if pagedNotes.length > 0}
        <label
          class="flex cursor-pointer items-center gap-2 px-2 pb-1 text-xs font-semibold text-muted"
        >
          <input
            type="checkbox"
            checked={pagedNotes.length > 0 && pagedNotes.every((n) => selectedIds.has(n.id))}
            onchange={toggleSelectAllPage}
            class="h-4 w-4 rounded border-line accent-primary"
          />
          {t("notes.selectAll")}
        </label>
      {/if}

      {#if loading}
        <p class="py-12 text-center text-xs text-muted">{t("common.loading")}</p>
      {:else if notes.length === 0}
        <p class="py-12 text-center text-xs text-muted">{t("notes.empty")}</p>
      {:else if pagedNotes.length === 0}
        <p class="py-12 text-center text-xs text-muted">{t("notes.noMatch")}</p>
      {:else}
        {#each pagedNotes as note (note.id)}
          {@const isSelected = selectedNote?.id === note.id}
          <div
            class="flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition {isSelected
              ? 'border-primary/50 bg-primary-soft/50'
              : 'border-line bg-surface hover:border-primary/30 hover:bg-subtle/60'}"
          >
            <input
              type="checkbox"
              checked={selectedIds.has(note.id)}
              onchange={() => toggleSelect(note.id)}
              class="h-4 w-4 shrink-0 rounded border-line accent-primary"
            />
            <button
              type="button"
              onclick={() => (selectedNote = note)}
              class="min-w-0 flex-1 overflow-hidden text-left"
            >
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="max-w-full truncate text-sm font-bold text-ink">{note.word}</span>
                {#if note.ipa}
                  <span class="max-w-full truncate font-mono text-[11px] text-primary"
                    >{note.ipa}</span
                  >
                {/if}
                {#each note.tags ?? [] as tg (tg)}
                  <span class="rounded bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted">
                    {tg === "starred" ? "★" : `#${tg}`}
                  </span>
                {/each}
              </div>
              <p class="mt-0.5 truncate text-xs font-medium text-teal">
                {stripHtmlToText(note.meaning)}
              </p>
            </button>

            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onclick={() => playWordAudio(note.word, undefined, 1.0, note.audioPath)}
                class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-primary"
              >
                <Volume2 class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onclick={() => (editingNote = note)}
                class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onclick={() => (confirmDeleteNote = note)}
                class="rounded-lg p-1.5 text-muted hover:bg-coral-soft hover:text-coral"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        {/each}
      {/if}

      {#if totalPages > 1}
        <div class="flex items-center justify-between border-t border-line-subtle pt-3 text-xs">
          <button
            type="button"
            disabled={currentPage === 1}
            onclick={() => (currentPage -= 1)}
            class="rounded-lg border border-line px-3 py-1 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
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
            class="rounded-lg border border-line px-3 py-1 font-semibold text-ink hover:bg-subtle disabled:opacity-40"
          >
            {t("common.next")}
          </button>
        </div>
      {/if}
    </div>

    <!-- Detail Inspector -->
    <div
      class="min-w-0 overflow-hidden break-words rounded-2xl border border-line bg-surface p-5 shadow-card lg:sticky lg:top-4 lg:self-start"
    >
      {#if selectedNote}
        <div class="space-y-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-2xl font-extrabold text-ink">{selectedNote.word}</h3>
              {#if selectedNote.ipa}
                <p class="mt-0.5 font-mono text-xs text-primary">{selectedNote.ipa}</p>
              {/if}
            </div>
            <button
              type="button"
              onclick={() =>
                selectedNote &&
                playWordAudio(selectedNote.word, undefined, 1.0, selectedNote.audioPath)}
              class="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-primary-fg"
            >
              <Volume2 class="h-4 w-4" />
            </button>
          </div>

          {#if selectedImageUrl}
            <img
              src={selectedImageUrl}
              alt={selectedNote.word}
              class="max-h-44 w-full rounded-xl border border-line-subtle bg-subtle/40 object-contain"
            />
          {/if}

          <div class="rounded-xl bg-teal-soft px-3.5 py-2.5 text-sm font-semibold text-teal">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            {@html sanitizeRichHtml(selectedNote.meaning)}
          </div>

          {#if selectedNote.exampleSentence}
            <div>
              <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
                {t("study.exampleTitle")}
              </span>
              <p class="mt-1 text-xs leading-relaxed text-ink italic">
                <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                "{@html sanitizeRichHtml(selectedNote.exampleSentence)}"
              </p>
            </div>
          {/if}

          {#if selectedNote.collocations.length > 0}
            <div>
              <span class="text-[10px] font-bold tracking-wider text-muted uppercase">
                {t("study.collocationsTitle")}
              </span>
              <div class="mt-1.5 flex flex-wrap gap-1.5">
                {#each selectedNote.collocations as coll, idx (idx)}
                  <span class="rounded-lg bg-subtle px-2.5 py-1 text-xs text-ink">{coll}</span>
                {/each}
              </div>
            </div>
          {/if}

          {#if (selectedNote.tags ?? []).length > 0}
            <div class="flex flex-wrap gap-1.5">
              {#each selectedNote.tags as tg (tg)}
                <span
                  class="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                >
                  #{tg}
                </span>
              {/each}
            </div>
          {/if}

          <div class="flex gap-2 border-t border-line-subtle pt-3">
            <button
              type="button"
              onclick={() => (editingNote = selectedNote)}
              class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-subtle py-2 text-xs font-semibold text-ink hover:border-primary/40"
            >
              <Pencil class="h-3.5 w-3.5" />
              {t("common.edit")}
            </button>
            <button
              type="button"
              onclick={() => (confirmDeleteNote = selectedNote)}
              class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-coral/30 bg-coral-soft px-3.5 py-2 text-xs font-semibold text-coral hover:opacity-90"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      {:else}
        <div class="flex h-full items-center justify-center text-center text-xs text-muted">
          {t("notes.selectPrompt")}
        </div>
      {/if}
    </div>
  </div>
</div>

{#if editingNote}
  <NoteFormModal
    open={true}
    deckId={deck.id}
    deckName={deck.name}
    editNote={editingNote}
    onClose={() => (editingNote = null)}
    onSaved={handleNoteSaved}
  />
{/if}

{#if creatingNew}
  <NoteFormModal
    open={true}
    deckId={deck.id}
    deckName={deck.name}
    onClose={() => (creatingNew = false)}
    onSaved={() => {
      void loadNotes();
      onChanged();
    }}
  />
{/if}

{#if confirmDeleteNote}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) confirmDeleteNote = null;
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-popover"
    >
      <div class="flex items-start gap-3">
        <div class="rounded-xl bg-coral-soft p-2.5 text-coral">
          <AlertTriangle class="h-5 w-5" />
        </div>
        <div>
          <h3 class="text-sm font-bold text-ink">{t("notes.deleteTitle")}</h3>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            {t("notes.deleteDesc", { word: confirmDeleteNote.word })}
          </p>
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onclick={() => (confirmDeleteNote = null)}
          class="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          onclick={handleConfirmDelete}
          class="rounded-xl bg-coral px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          {t("common.delete")}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if confirmBulkDelete}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) confirmBulkDelete = false;
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-popover"
    >
      <div class="flex items-start gap-3">
        <div class="rounded-xl bg-coral-soft p-2.5 text-coral">
          <AlertTriangle class="h-5 w-5" />
        </div>
        <div>
          <h3 class="text-sm font-bold text-ink">
            {t("notes.bulkDeleteTitle", { count: selectedIds.size })}
          </h3>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            {t("notes.bulkDeleteDesc", { count: selectedIds.size })}
          </p>
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onclick={() => (confirmBulkDelete = false)}
          class="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          onclick={handleBulkDelete}
          class="rounded-xl bg-coral px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          {t("common.delete")}
        </button>
      </div>
    </div>
  </div>
{/if}
