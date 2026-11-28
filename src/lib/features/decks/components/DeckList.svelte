<script lang="ts">
  import {
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    List,
    Pencil,
    Play,
    Plus,
    Search,
    Trash2,
  } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { DeckWithStats } from "$lib/shared/types";

  interface Props {
    decks: DeckWithStats[];
    onStudy: (deck: DeckWithStats) => void;
    onAddCard: (deck: DeckWithStats) => void;
    onManageNotes: (deck: DeckWithStats) => void;
    onEditDeck: (deck: DeckWithStats) => void;
    onDelete: (deck: DeckWithStats) => void;
    onCreateDeck: () => void;
  }

  let { decks, onStudy, onAddCard, onManageNotes, onEditDeck, onDelete, onCreateDeck }: Props =
    $props();

  let searchQuery = $state("");
  let onlyDue = $state(false);
  let confirmDeleteTarget = $state<DeckWithStats | null>(null);

  const filteredDecks = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    return decks.filter((d) => {
      if (onlyDue && d.newCount + d.dueCount === 0) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) || (d.description?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  function handleConfirmDelete() {
    if (!confirmDeleteTarget) return;
    const target = confirmDeleteTarget;
    confirmDeleteTarget = null;
    onDelete(target);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (confirmDeleteTarget && e.key === "Escape") {
      confirmDeleteTarget = null;
    }
  }}
/>

{#if decks.length === 0}
  <div
    class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center shadow-card"
  >
    <div class="mb-4 rounded-2xl bg-primary-soft p-4 text-primary">
      <BookOpen class="h-8 w-8" />
    </div>
    <h3 class="text-lg font-bold text-ink">{t("decks.emptyTitle")}</h3>
    <p class="mt-1.5 max-w-sm text-sm text-muted">{t("decks.emptyDesc")}</p>
    <button
      type="button"
      onclick={onCreateDeck}
      class="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-fg hover:bg-primary-hover"
    >
      <Plus class="h-4 w-4" />
      {t("dashboard.createFirstDeck")}
    </button>
  </div>
{:else}
  <!-- Search & Filter Bar -->
  <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
    <div class="relative min-w-48 flex-1 sm:max-w-xs">
      <Search class="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
      <input
        type="text"
        bind:value={searchQuery}
        placeholder={t("decks.searchPlaceholder")}
        class="w-full rounded-xl border border-line bg-surface py-2 pr-3 pl-8 text-xs text-ink placeholder-subtle-ink shadow-xs focus:border-primary focus:outline-none"
      />
    </div>

    <div class="flex items-center gap-2 text-xs">
      <button
        type="button"
        onclick={() => (onlyDue = !onlyDue)}
        class="rounded-xl border px-3 py-1.5 font-semibold transition {onlyDue
          ? 'border-primary/40 bg-primary-soft text-primary'
          : 'border-line bg-surface text-muted hover:text-ink'}"
      >
        {t("decks.onlyDue")}
      </button>
      <span class="font-mono text-[11px] text-muted">
        {filteredDecks.length}/{decks.length}
      </span>
    </div>
  </div>

  {#if filteredDecks.length === 0}
    <div
      class="rounded-2xl border border-dashed border-line bg-surface py-12 text-center text-xs text-muted"
    >
      {t("decks.noMatch")}
    </div>
  {:else}
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each filteredDecks as deck (deck.id)}
        {@const readyCount = deck.newCount + deck.dueCount}
        {@const learnedCount = Math.max(0, deck.totalCards - deck.newCount)}
        {@const progressPct =
          deck.totalCards > 0 ? Math.round((learnedCount / deck.totalCards) * 100) : 0}
        <div
          class="group @container relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border bg-surface p-4 shadow-card transition hover:shadow-elevated sm:p-5 {readyCount >
          0
            ? 'border-line hover:border-primary/50'
            : 'border-line hover:border-primary/30'}"
        >
          <!-- Top 3px accent strip -->
          <div
            class="absolute inset-x-0 top-0 h-[3px] {readyCount > 0
              ? 'bg-gradient-to-r from-primary to-teal'
              : 'bg-line-subtle'}"
          ></div>

          <div>
            <div class="flex items-start justify-between gap-2 pt-0.5">
              <div class="min-w-0 flex-1">
                <h3 class="truncate text-base font-bold text-ink">{deck.name}</h3>
                {#if deck.description}
                  <p class="mt-0.5 line-clamp-2 text-xs text-muted">{deck.description}</p>
                {/if}
              </div>

              <div class="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onclick={() => onEditDeck(deck)}
                  title={t("common.edit")}
                  class="rounded-lg p-1.5 text-subtle-ink opacity-70 transition hover:bg-subtle hover:text-ink group-hover:opacity-100"
                >
                  <Pencil class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onclick={() => (confirmDeleteTarget = deck)}
                  title={t("common.delete")}
                  class="rounded-lg p-1.5 text-subtle-ink opacity-70 transition hover:bg-coral-soft hover:text-coral group-hover:opacity-100"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <!-- Stats Ribbon -->
            <div class="mt-4 grid grid-cols-3 gap-2">
              <div class="rounded-xl bg-sky-soft px-2.5 py-2 text-center">
                <span class="block text-[10px] font-bold tracking-wide text-sky uppercase">
                  {t("decks.newLabel")}
                </span>
                <span class="mt-0.5 block font-mono text-sm font-bold text-ink">
                  {deck.newCount}
                </span>
              </div>
              <div class="rounded-xl bg-amber-soft px-2.5 py-2 text-center">
                <span class="block text-[10px] font-bold tracking-wide text-amber uppercase">
                  {t("decks.dueLabel")}
                </span>
                <span class="mt-0.5 block font-mono text-sm font-bold text-ink">
                  {deck.dueCount}
                </span>
              </div>
              <div class="rounded-xl bg-subtle px-2.5 py-2 text-center">
                <span class="block text-[10px] font-bold tracking-wide text-muted uppercase">
                  {t("decks.totalLabel")}
                </span>
                <span class="mt-0.5 block font-mono text-sm font-bold text-ink">
                  {deck.totalCards}
                </span>
              </div>
            </div>

            <!-- Progress bar -->
            <div class="mt-3.5">
              <div class="mb-1 flex items-center justify-between text-[11px] text-muted">
                <span>{t("decks.progress")}</span>
                <span class="font-mono font-semibold text-ink">{progressPct}%</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  class="h-full rounded-full bg-teal transition-all"
                  style={`width: ${progressPct}%`}
                ></div>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="mt-4 flex items-center gap-2 border-t border-line-subtle pt-3.5">
            <button
              type="button"
              onclick={() => onStudy(deck)}
              class="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition {readyCount >
              0
                ? 'bg-primary text-primary-fg hover:bg-primary-hover'
                : 'border border-line bg-subtle text-ink hover:bg-primary-soft hover:text-primary'}"
            >
              {#if readyCount > 0}
                <Play class="h-3.5 w-3.5 shrink-0" />
                <span class="truncate">{t("decks.studyNow", { count: readyCount })}</span>
              {:else}
                <CheckCircle2 class="h-3.5 w-3.5 shrink-0 text-teal" />
                <span class="truncate">{t("decks.reviewedAll")}</span>
              {/if}
            </button>
            <button
              type="button"
              onclick={() => onAddCard(deck)}
              title={t("decks.addWord")}
              class="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
            >
              <Plus class="h-3.5 w-3.5 text-primary" />
              <span class="hidden @[260px]:inline">{t("common.add")}</span>
            </button>
            <button
              type="button"
              onclick={() => onManageNotes(deck)}
              title={t("decks.manageWords")}
              class="inline-flex shrink-0 items-center justify-center rounded-xl border border-line bg-surface p-2 text-muted transition hover:bg-subtle hover:text-ink"
            >
              <List class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
{/if}

{#if confirmDeleteTarget}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) confirmDeleteTarget = null;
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
          <h3 class="text-sm font-bold text-ink">{t("decks.deleteTitle")}</h3>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            {t("decks.deleteDesc", {
              name: confirmDeleteTarget.name,
              count: confirmDeleteTarget.totalCards,
            })}
          </p>
        </div>
      </div>

      <div class="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onclick={() => (confirmDeleteTarget = null)}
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
