<script lang="ts">
  import { ChevronDown, ChevronUp, Pencil, Plus, Search, Volume2, X } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { playWordAudio } from "$lib/shared/audio";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { DeckWithStats, DictionaryEntry } from "$lib/shared/types";

  export interface LookupAnchorRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }

  interface Props {
    open: boolean;
    anchorRect: LookupAnchorRect | null;
    decks: DeckWithStats[];
    selectedDeckId: string;
    creatingDeck: boolean;
    newDeckName: string;
    manualQuery: string;
    lookingUp: boolean;
    lookupResult: DictionaryEntry | null;
    customMeaning: string;
    contextSentence: string;
    onQuickCreateDeck: (e: SubmitEvent) => void;
    onManualSearch: (e: SubmitEvent) => void;
    onSaveWithContext: () => void;
    onClose: () => void;
  }

  let {
    open,
    anchorRect,
    decks,
    selectedDeckId = $bindable(),
    creatingDeck = $bindable(),
    newDeckName = $bindable(),
    manualQuery = $bindable(),
    lookingUp,
    lookupResult,
    customMeaning = $bindable(),
    contextSentence = $bindable(),
    onQuickCreateDeck,
    onManualSearch,
    onSaveWithContext,
    onClose,
  }: Props = $props();

  let popupEl = $state<HTMLDivElement | null>(null);
  let isMobile = $state(false);
  let expanded = $state(false);
  let viewportW = $state(1280);
  let viewportH = $state(800);
  let touchStartY = 0;

  $effect(() => {
    if (open) {
      expanded = !anchorRect && !lookupResult;
    }
  });

  function updateViewport() {
    if (typeof window === "undefined") return;
    viewportW = window.innerWidth;
    viewportH = window.innerHeight;
    isMobile = viewportW < 768;
  }

  function handleWindowPointerDown(e: PointerEvent) {
    if (!open || !popupEl) return;
    const target = e.target as Node | null;
    if (!target || popupEl.contains(target)) return;
    if (target instanceof HTMLElement && target.closest("[data-reader-word='true']")) return;
    onClose();
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (open && e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  function handleTouchStart(e: TouchEvent) {
    touchStartY = e.touches[0]?.clientY ?? 0;
  }

  function handleTouchEnd(e: TouchEvent) {
    const endY = e.changedTouches[0]?.clientY ?? 0;
    const delta = endY - touchStartY;
    if (delta > 60) {
      if (expanded) expanded = false;
      else onClose();
    } else if (delta < -50 && !expanded) {
      expanded = true;
    }
  }

  onMount(() => {
    updateViewport();
    window.addEventListener("resize", updateViewport);
    window.addEventListener("pointerdown", handleWindowPointerDown);
    window.addEventListener("keydown", handleWindowKeydown);
  });

  onDestroy(() => {
    if (typeof window === "undefined") return;
    window.removeEventListener("resize", updateViewport);
    window.removeEventListener("pointerdown", handleWindowPointerDown);
    window.removeEventListener("keydown", handleWindowKeydown);
  });

  const desktopStyle = $derived.by(() => {
    const width = Math.min(390, viewportW - 24);
    if (!anchorRect) {
      const left = Math.max(12, Math.round((viewportW - width) / 2));
      return `width: ${width}px; left: ${left}px; top: 76px;`;
    }

    const centerX = (anchorRect.left + anchorRect.right) / 2;
    const left = Math.max(12, Math.min(viewportW - width - 12, Math.round(centerX - width / 2)));
    const spaceBelow = viewportH - anchorRect.bottom - 12;
    const spaceAbove = anchorRect.top - 12;

    if (spaceBelow >= 270 || spaceBelow >= spaceAbove) {
      const top = Math.min(viewportH - 120, Math.round(anchorRect.bottom + 8));
      return `width: ${width}px; left: ${left}px; top: ${top}px; max-height: ${Math.max(220, spaceBelow - 4)}px;`;
    }
    const bottom = Math.round(viewportH - anchorRect.top + 8);
    return `width: ${width}px; left: ${left}px; bottom: ${bottom}px; max-height: ${Math.max(220, spaceAbove - 4)}px;`;
  });

  const primaryMeaning = $derived(
    lookupResult?.senses[0]?.definitionVi ??
      lookupResult?.meaningVi ??
      lookupResult?.senses[0]?.definitionEn ??
      lookupResult?.meaningEn ??
      "",
  );
</script>

{#if open}
  {#if isMobile}
    <div
      bind:this={popupEl}
      role="dialog"
      aria-label={t("reader.quickLookupTitle")}
      class="fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-3xl border-t border-line bg-elevated pb-[env(safe-area-inset-bottom)] shadow-popover backdrop-blur-md transition-all {expanded
        ? 'max-h-[82vh]'
        : 'max-h-[44vh]'}"
    >
      <div class="flex shrink-0 items-center justify-between px-4 pt-2.5 pb-1.5">
        <div class="w-8"></div>
        <button
          type="button"
          ontouchstart={handleTouchStart}
          ontouchend={handleTouchEnd}
          onclick={() => (expanded = !expanded)}
          aria-label={t("reader.quickLookupTitle")}
          class="flex h-6 w-24 items-center justify-center"
        >
          <span class="h-1 w-10 rounded-full bg-line"></span>
        </button>
        <div class="flex items-center gap-1">
          <button
            type="button"
            onclick={() => (expanded = !expanded)}
            class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            {#if expanded}
              <ChevronDown class="h-4 w-4" />
            {:else}
              <ChevronUp class="h-4 w-4" />
            {/if}
          </button>
          <button
            type="button"
            onclick={onClose}
            title={t("common.close")}
            class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        {#if !expanded && lookupResult && !lookingUp}
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="text-lg font-extrabold text-ink">{lookupResult.word}</h3>
                {#if lookupResult.matchedForm}
                  <span
                    class="rounded bg-amber-soft px-1.5 py-0.5 text-[10px] font-semibold text-amber"
                  >
                    ← {lookupResult.matchedForm}
                  </span>
                {/if}
              </div>
              <div class="flex flex-wrap gap-2 font-mono text-xs">
                {#if lookupResult.ipaUs}
                  <span class="text-primary">US {lookupResult.ipaUs}</span>
                {/if}
                {#if lookupResult.ipaUk && lookupResult.ipaUk !== lookupResult.ipaUs}
                  <span class="text-sky">UK {lookupResult.ipaUk}</span>
                {:else if !lookupResult.ipaUs && lookupResult.ipa}
                  <span class="text-primary">{lookupResult.ipa}</span>
                {/if}
              </div>
            </div>
            <button
              type="button"
              onclick={() => playWordAudio(lookupResult!.word)}
              class="shrink-0 rounded-full bg-primary-soft p-2 text-primary hover:bg-primary hover:text-primary-fg"
            >
              <Volume2 class="h-4 w-4" />
            </button>
          </div>

          <p class="text-sm leading-relaxed font-semibold text-teal">
            {primaryMeaning || t("reader.noMeaning")}
          </p>

          {@render deckSelector()}

          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              onclick={onSaveWithContext}
              disabled={!selectedDeckId}
              class="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
            >
              <Plus class="h-3.5 w-3.5" />
              {t("reader.quickSave")}
            </button>
            <button
              type="button"
              onclick={() => (expanded = true)}
              class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-semibold text-ink hover:bg-subtle"
            >
              <Pencil class="h-3.5 w-3.5" />
              {t("reader.detailAndEdit")}
            </button>
          </div>
        {:else}
          {@render fullContent()}
        {/if}
      </div>
    </div>
  {:else}
    <div
      bind:this={popupEl}
      role="dialog"
      aria-label={t("reader.quickLookupTitle")}
      style={desktopStyle}
      class="fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-line bg-elevated shadow-popover backdrop-blur-md"
    >
      <div
        class="flex shrink-0 items-center justify-between border-b border-line-subtle px-3.5 py-2"
      >
        <span class="text-xs font-bold text-ink">{t("reader.quickLookupTitle")}</span>
        <div class="flex items-center gap-1">
          <button
            type="button"
            onclick={() => (expanded = !expanded)}
            class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-subtle hover:text-ink"
          >
            <Pencil class="h-3 w-3" />
            {expanded ? t("reader.compact") : t("reader.editAndSave")}
          </button>
          <button
            type="button"
            onclick={onClose}
            title={t("common.close")}
            class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div class="flex-1 space-y-3 overflow-y-auto p-3.5">
        {@render fullContent()}
      </div>
    </div>
  {/if}
{/if}

{#snippet deckSelector()}
  <div class="space-y-1.5 pt-1">
    <div class="flex items-center gap-1.5">
      {#if decks.length > 0}
        <Select
          options={decks.map((d) => ({ value: d.id, label: d.name }))}
          bind:value={selectedDeckId}
          prefix={t("reader.saveTo")}
          direction="up"
          class="flex-1"
        />
      {:else}
        <span class="flex-1 text-xs text-muted">{t("reader.noDecksYet")}</span>
      {/if}
      <button
        type="button"
        onclick={() => (creatingDeck = !creatingDeck)}
        title={t("reader.newDeckPlaceholder")}
        class="shrink-0 rounded-xl border border-line bg-surface p-2 text-muted hover:border-primary/40 hover:text-primary"
      >
        <Plus class="h-3.5 w-3.5" />
      </button>
    </div>

    {#if creatingDeck}
      <form onsubmit={onQuickCreateDeck} class="flex gap-1.5">
        <input
          type="text"
          bind:value={newDeckName}
          placeholder={t("reader.newDeckPlaceholder")}
          class="flex-1 rounded-xl border border-line bg-subtle px-2.5 py-1.5 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newDeckName.trim()}
          class="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
        >
          {t("reader.create")}
        </button>
      </form>
    {/if}
  </div>
{/snippet}

{#snippet fullContent()}
  {#if expanded || !lookupResult}
    <form onsubmit={onManualSearch} class="flex gap-1.5">
      <div class="relative flex-1">
        <Search class="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          type="text"
          bind:value={manualQuery}
          placeholder={t("reader.manualQueryPlaceholder")}
          class="w-full rounded-xl border border-line bg-subtle py-2 pr-2.5 pl-8 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={lookingUp || !manualQuery.trim()}
        class="rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:bg-primary hover:text-primary-fg disabled:opacity-40"
      >
        {t("reader.lookupAction")}
      </button>
    </form>
  {/if}

  {#if lookingUp}
    <p class="py-5 text-center text-xs text-muted">{t("reader.lookingUp")}</p>
  {:else if lookupResult}
    <div class="space-y-2.5 {expanded ? 'border-t border-line-subtle pt-2.5' : ''}">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <p class="text-lg font-extrabold text-ink">{lookupResult.word}</p>
            {#if lookupResult.matchedForm}
              <span
                class="rounded bg-amber-soft px-1.5 py-0.5 text-[10px] font-semibold text-amber"
              >
                ← {lookupResult.matchedForm}
              </span>
            {/if}
          </div>
          <div class="flex flex-wrap gap-2 font-mono text-xs">
            {#if lookupResult.ipaUs}
              <span class="text-primary">US {lookupResult.ipaUs}</span>
            {/if}
            {#if lookupResult.ipaUk && lookupResult.ipaUk !== lookupResult.ipaUs}
              <span class="text-sky">UK {lookupResult.ipaUk}</span>
            {:else if !lookupResult.ipaUs && lookupResult.ipa}
              <span class="text-primary">{lookupResult.ipa}</span>
            {/if}
          </div>
        </div>
        <button
          type="button"
          onclick={() => playWordAudio(lookupResult!.word)}
          class="shrink-0 rounded-full bg-primary-soft p-2 text-primary hover:bg-primary hover:text-primary-fg"
        >
          <Volume2 class="h-4 w-4" />
        </button>
      </div>

      {#if lookupResult.senses.length > 0}
        <div class="max-h-44 space-y-2 overflow-y-auto pr-1">
          {#each lookupResult.senses as sense, sIdx (sIdx)}
            <div class="space-y-0.5 border-l-2 border-line pl-2.5 text-xs">
              <div class="flex flex-wrap items-center gap-1">
                <span
                  class="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary"
                >
                  {sense.pos}
                </span>
                {#each sense.tags as tag, tagIdx (tagIdx)}
                  <span class="rounded bg-subtle px-1 py-0.5 text-[10px] text-muted">
                    {tag}
                  </span>
                {/each}
              </div>
              {#if sense.definitionVi}
                <p class="font-medium text-teal">{sense.definitionVi}</p>
              {/if}
              {#if sense.definitionEn}
                <p class="text-ink">{sense.definitionEn}</p>
              {/if}
              {#if sense.synonyms.length > 0}
                <p class="text-[11px] text-muted">
                  {t("dictionary.synonyms")}
                  {sense.synonyms.join(", ")}
                </p>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <p class="text-sm font-medium text-teal">
          {lookupResult.meaningVi ?? lookupResult.meaningEn ?? t("reader.noMeaning")}
        </p>
      {/if}

      {#if expanded}
        <div>
          <label class="mb-1 block text-[11px] font-medium text-muted" for="reader-meaning">
            {t("reader.meaningEditable")}
          </label>
          <textarea
            id="reader-meaning"
            rows="2"
            bind:value={customMeaning}
            class="w-full rounded-xl border border-line bg-subtle p-2 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          ></textarea>
        </div>

        <div>
          <label class="mb-1 block text-[11px] font-medium text-muted" for="reader-context">
            {t("reader.contextOptional")}
          </label>
          <textarea
            id="reader-context"
            rows="2"
            bind:value={contextSentence}
            class="w-full rounded-xl border border-line bg-subtle p-2 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          ></textarea>
        </div>
      {/if}

      {@render deckSelector()}

      <button
        type="button"
        onclick={onSaveWithContext}
        disabled={!selectedDeckId}
        class="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
      >
        <Plus class="h-3.5 w-3.5" />
        {t("reader.saveCardBtn")}
      </button>
    </div>
  {:else if manualQuery.trim()}
    <div class="space-y-2.5 border-t border-line-subtle pt-2.5">
      <p class="text-sm font-bold text-ink">{manualQuery.trim()}</p>
      <div>
        <label class="mb-1 block text-[11px] font-medium text-muted" for="reader-meaning-fallback">
          {t("reader.meaningEditable")}
        </label>
        <textarea
          id="reader-meaning-fallback"
          rows="2"
          bind:value={customMeaning}
          class="w-full rounded-xl border border-line bg-subtle p-2 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        ></textarea>
      </div>
      {@render deckSelector()}
      <button
        type="button"
        onclick={onSaveWithContext}
        disabled={!selectedDeckId}
        class="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
      >
        <Plus class="h-3.5 w-3.5" />
        {t("reader.saveCardBtn")}
      </button>
    </div>
  {:else}
    <p class="py-4 text-center text-xs text-muted">
      {t("reader.tapHint")}
    </p>
  {/if}
{/snippet}
