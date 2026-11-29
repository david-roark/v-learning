<script lang="ts">
  import {
    BookOpenText,
    Clock,
    FileText,
    Globe,
    Loader2,
    Play,
    Search,
    Trash2,
    Upload,
  } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import type { ReaderHistoryItem } from "./readerHistory";

  interface Props {
    webUrl: string;
    parsingFile: boolean;
    loadingTarget: string;
    openingHistoryId: string | null;
    history: ReaderHistoryItem[];
    onLoadUrl: (e: SubmitEvent) => void;
    onFileUpload: (e: Event) => void;
    onStartPasteText: () => void;
    onOpenHistoryItem: (item: ReaderHistoryItem) => void;
    onDeleteHistoryItem: (id: string) => void;
    onClearHistory: () => void;
  }

  let {
    webUrl = $bindable(),
    parsingFile,
    loadingTarget,
    openingHistoryId,
    history,
    onLoadUrl,
    onFileUpload,
    onStartPasteText,
    onOpenHistoryItem,
    onDeleteHistoryItem,
    onClearHistory,
  }: Props = $props();

  let urlInputEl = $state<HTMLInputElement | null>(null);
  let filterKind = $state<"all" | "doc" | "article" | "youtube" | "text">("all");
  let historySearch = $state("");

  const filteredHistory = $derived.by(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      if (filterKind === "doc" && item.kind !== "pdf" && item.kind !== "epub") return false;
      if (filterKind === "article" && item.kind !== "article") return false;
      if (filterKind === "youtube" && item.kind !== "youtube") return false;
      if (filterKind === "text" && item.kind !== "text") return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
  });

  function formatRelativeTime(ts: number): string {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return "vừa xong";
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}d`;
  }

  function focusUrlInput() {
    urlInputEl?.focus();
  }
</script>

<div class="w-full space-y-6">
  <!-- Header -->
  <div>
    <h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
      {t("reader.title")}
    </h1>
    <p class="mt-1 text-xs text-muted sm:text-sm">{t("reader.subtitle")}</p>
  </div>

  <!-- 4 Source Cards + URL Input -->
  <div class="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <label
        class="group cursor-pointer rounded-2xl border border-line bg-subtle/60 p-4 transition hover:border-primary/50 hover:bg-primary-soft/40"
      >
        <div class="flex items-center justify-between">
          <span
            class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-soft text-amber"
          >
            <Upload class="h-4 w-4" />
          </span>
          <span
            class="rounded-md bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted"
          >
            .PDF .EPUB
          </span>
        </div>
        <h3 class="mt-3 text-xs font-bold text-ink">{t("reader.srcPdf")}</h3>
        <p class="mt-0.5 text-[11px] text-muted">{t("reader.srcPdfDesc")}</p>
        <input
          type="file"
          accept=".epub,.pdf,.txt,.md,.srt,.vtt"
          onchange={onFileUpload}
          class="hidden"
        />
      </label>

      <button
        type="button"
        onclick={focusUrlInput}
        class="group rounded-2xl border border-line bg-subtle/60 p-4 text-left transition hover:border-primary/50 hover:bg-primary-soft/40"
      >
        <div class="flex items-center justify-between">
          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-soft text-sky">
            <Globe class="h-4 w-4" />
          </span>
          <span
            class="rounded-md bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted"
          >
            URL
          </span>
        </div>
        <h3 class="mt-3 text-xs font-bold text-ink">{t("reader.srcWeb")}</h3>
        <p class="mt-0.5 text-[11px] text-muted">{t("reader.srcWebDesc")}</p>
      </button>

      <button
        type="button"
        onclick={focusUrlInput}
        class="group rounded-2xl border border-line bg-subtle/60 p-4 text-left transition hover:border-primary/50 hover:bg-primary-soft/40"
      >
        <div class="flex items-center justify-between">
          <span
            class="flex h-9 w-9 items-center justify-center rounded-xl bg-coral-soft text-coral"
          >
            <Play class="h-4 w-4" />
          </span>
          <span
            class="rounded-md bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted"
          >
            YOUTUBE
          </span>
        </div>
        <h3 class="mt-3 text-xs font-bold text-ink">{t("reader.srcVideo")}</h3>
        <p class="mt-0.5 text-[11px] text-muted">{t("reader.srcVideoDesc")}</p>
      </button>

      <button
        type="button"
        onclick={onStartPasteText}
        class="group rounded-2xl border border-line bg-subtle/60 p-4 text-left transition hover:border-primary/50 hover:bg-primary-soft/40"
      >
        <div class="flex items-center justify-between">
          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-soft text-teal">
            <BookOpenText class="h-4 w-4" />
          </span>
          <span
            class="rounded-md bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted"
          >
            .TXT .SRT
          </span>
        </div>
        <h3 class="mt-3 text-xs font-bold text-ink">{t("reader.srcText")}</h3>
        <p class="mt-0.5 text-[11px] text-muted">{t("reader.srcTextDesc")}</p>
      </button>
    </div>

    <form onsubmit={onLoadUrl} class="flex gap-2">
      <div class="relative flex-1">
        <Globe class="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          bind:this={urlInputEl}
          type="url"
          bind:value={webUrl}
          placeholder={t("reader.urlPlaceholder")}
          class="w-full rounded-xl border border-line bg-subtle py-2.5 pr-4 pl-10 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={parsingFile || !webUrl.trim()}
        class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
      >
        {#if parsingFile}
          <Loader2 class="h-3.5 w-3.5 animate-spin" />
          {t("reader.opening")}
        {:else}
          {t("reader.openUrl")}
        {/if}
      </button>
    </form>

    {#if parsingFile}
      <div
        class="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary-soft px-3.5 py-2.5 text-xs text-primary"
      >
        <Loader2 class="h-4 w-4 shrink-0 animate-spin" />
        <span class="truncate">{t("reader.loadingTarget", { target: loadingTarget })}</span>
      </div>
    {/if}
  </div>

  <!-- Library & History -->
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2 text-sm font-bold text-ink">
        <Clock class="h-4 w-4 text-primary" />
        <span>{t("reader.historyTitle")} ({history.length})</span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        {#if history.length > 0}
          <div class="relative">
            <Search class="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              bind:value={historySearch}
              placeholder={t("reader.searchHistory")}
              class="w-40 rounded-xl border border-line bg-surface py-1.5 pr-3 pl-8 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:outline-none sm:w-48"
            />
          </div>
          <button
            type="button"
            onclick={onClearHistory}
            class="text-xs font-medium text-muted hover:text-coral"
          >
            {t("reader.clearAll")}
          </button>
        {/if}
      </div>
    </div>

    {#if history.length > 0}
      <div class="flex flex-wrap gap-1.5">
        {#each [{ id: "all", label: t("reader.filterAll") }, { id: "doc", label: t("reader.filterPdf") }, { id: "article", label: t("reader.filterWeb") }, { id: "youtube", label: t("reader.filterVideo") }, { id: "text", label: t("reader.filterText") }] as const as f (f.id)}
          <button
            type="button"
            onclick={() => (filterKind = f.id)}
            class="rounded-full border px-3 py-1 text-xs font-semibold transition {filterKind ===
            f.id
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-line bg-surface text-muted hover:text-ink'}"
          >
            {f.label}
          </button>
        {/each}
      </div>
    {/if}

    {#if filteredHistory.length === 0}
      <div
        class="rounded-2xl border border-dashed border-line bg-surface py-14 text-center text-xs text-muted shadow-card"
      >
        {t("reader.historyEmpty")}
      </div>
    {:else}
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each filteredHistory as item (item.id)}
          {@const isOpening = openingHistoryId === item.id}
          <div
            class="group relative flex flex-col justify-between rounded-2xl border p-4 shadow-card transition {isOpening
              ? 'border-primary bg-primary-soft'
              : parsingFile
                ? 'pointer-events-none border-line bg-surface opacity-50'
                : 'border-line bg-surface hover:border-primary/40 hover:shadow-elevated'}"
          >
            <button
              type="button"
              disabled={parsingFile}
              onclick={() => onOpenHistoryItem(item)}
              class="flex flex-col items-start text-left"
            >
              <div class="mb-2.5 flex w-full items-center justify-between gap-2">
                <span
                  class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-bold {item.kind ===
                  'youtube'
                    ? 'bg-coral-soft text-coral'
                    : item.kind === 'article'
                      ? 'bg-sky-soft text-sky'
                      : item.kind === 'pdf'
                        ? 'bg-amber-soft text-amber'
                        : 'bg-teal-soft text-teal'}"
                >
                  {#if isOpening}
                    <Loader2 class="h-3 w-3 animate-spin" />
                    {t("reader.opening")}
                  {:else if item.kind === "youtube"}
                    <Play class="h-3 w-3" />
                    YouTube
                  {:else if item.kind === "article"}
                    <Globe class="h-3 w-3" />
                    Web
                  {:else}
                    <FileText class="h-3 w-3" />
                    {item.kind.toUpperCase()}
                  {/if}
                </span>
                <span class="font-mono text-[11px] text-subtle-ink">
                  {formatRelativeTime(item.openedAt)}
                </span>
              </div>

              <h3 class="line-clamp-2 pr-5 text-sm font-bold text-ink">
                {item.title}
              </h3>
              <p class="mt-1 line-clamp-1 w-full text-[11px] text-muted">{item.subtitle}</p>
            </button>

            <div class="mt-3 flex items-center justify-between border-t border-line-subtle pt-2.5">
              <span class="text-[11px] text-muted">
                {#if item.lastPos !== undefined}
                  {t("reader.readingAt", {
                    pos: item.kind === "pdf" ? `P.${item.lastPos}` : `Ch.${item.lastPos + 1}`,
                  })}
                {:else}
                  {t("reader.clickToReopen")}
                {/if}
              </span>
              <button
                type="button"
                onclick={() => onDeleteHistoryItem(item.id)}
                title={t("common.delete")}
                class="rounded-lg p-1 text-subtle-ink opacity-70 transition hover:bg-coral-soft hover:text-coral group-hover:opacity-100"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
