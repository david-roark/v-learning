<script lang="ts">
  import { openUrl } from "@tauri-apps/plugin-opener";
  import {
    BookA,
    Database,
    Download,
    ExternalLink,
    Globe,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    Upload,
    Volume2,
  } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import { playWordAudio } from "$lib/shared/audio";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import type { DeckWithStats, DictPackInfo, DictionaryEntry } from "$lib/shared/types";
  import { dictionaryApi } from "../api";

  interface Props {
    decks: DeckWithStats[];
    onCardAdded: () => void;
    openPackSignal?: number;
    onPackChanged?: (info: DictPackInfo) => void;
  }

  let { decks, onCardAdded, openPackSignal = 0, onPackChanged }: Props = $props();

  let query = $state("");
  let entries = $state<DictionaryEntry[]>([]);
  let packInfo = $state<DictPackInfo | null>(null);
  const DICT_RELEASES_URL = "https://github.com/david-roark/v-learning/releases";
  let installingDbPack = $state(false);
  let downloadingDbPack = $state(false);
  let installProgress = $state(0);
  let totalCount = $state(0);
  let selectedDeckId = $state("");
  let loading = $state(false);
  let showImport = $state(false);

  $effect(() => {
    if (!selectedDeckId && decks.length > 0) {
      selectedDeckId = decks[0].id;
    }
  });

  async function loadList() {
    loading = true;
    try {
      const [list, count] = await Promise.all([
        dictionaryApi.search(query.trim(), 40),
        dictionaryApi.count(),
      ]);
      entries = list;
      totalCount = count;
    } catch (err) {
      toast.error(err);
    } finally {
      loading = false;
    }
  }

  async function handleQuickSearch(word: string) {
    query = word;
    await loadList();
  }

  async function handleOnlineLookup(e: Event) {
    e.preventDefault();
    if (!query.trim()) return;
    loading = true;
    try {
      const entry = await dictionaryApi.lookup(query.trim());
      entries = [entry, ...entries.filter((x) => x.id !== entry.id)];
      totalCount = await dictionaryApi.count();
    } catch (err) {
      toast.error(err);
    } finally {
      loading = false;
    }
  }

  async function handleSaveCard(entry: DictionaryEntry) {
    if (!selectedDeckId) {
      toast.error("Hãy tạo ít nhất 1 bộ thẻ trước khi lưu.");
      return;
    }
    try {
      await notesApi.create({
        deckId: selectedDeckId,
        noteType: "vocab",
        word: entry.word,
        ipa: entry.ipa ?? undefined,
        meaning: entry.meaningVi ?? entry.meaningEn ?? entry.word,
        exampleSentence: entry.exampleSentence ?? undefined,
      });
      toast.success(`Đã thêm "${entry.word}" vào bộ thẻ!`);
      onCardAdded();
    } catch (err) {
      toast.error(err);
    }
  }

  async function handleFileUpload(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    loading = true;
    try {
      const text = await file.text();
      const imported = await dictionaryApi.importTsv(text);
      toast.success(`Đã import thành công ${imported} mục từ vào từ điển offline.`);
      await loadList();
    } catch (err) {
      toast.error(err);
    } finally {
      loading = false;
      input.value = "";
    }
  }

  async function handleInstallDbPack(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    installingDbPack = true;
    installProgress = 0;
    try {
      packInfo = await dictionaryApi.installPackFile(file, (pct) => {
        installProgress = pct;
      });
      onPackChanged?.(packInfo);
      toast.success(
        `Đã cài đặt gói từ điển "${packInfo.profile ?? "offline"}" (${packInfo.wordCount.toLocaleString()} từ, ${packInfo.formCount.toLocaleString()} biến thể).`,
      );
      await loadList();
    } catch (err) {
      toast.error(err);
    } finally {
      installingDbPack = false;
      installProgress = 0;
      input.value = "";
    }
  }

  async function handleDownloadLatestPack() {
    if (downloadingDbPack || installingDbPack) return;
    downloadingDbPack = true;
    try {
      packInfo = await dictionaryApi.downloadLatestPack("modern");
      onPackChanged?.(packInfo);
      toast.success(
        `Đã tải & cập nhật gói từ điển "${packInfo.profile ?? "modern"}" (${packInfo.wordCount.toLocaleString()} từ, v${packInfo.schemaVersion ?? "2"}).`,
      );
      await loadList();
    } catch (err) {
      toast.error(err);
    } finally {
      downloadingDbPack = false;
    }
  }

  async function handleOpenReleases() {
    try {
      await openUrl(DICT_RELEASES_URL);
    } catch {
      window.open(DICT_RELEASES_URL, "_blank", "noopener,noreferrer");
    }
  }

  async function handleRemoveDbPack() {
    installingDbPack = true;
    try {
      await dictionaryApi.removePack();
      packInfo = await dictionaryApi.getPackInfo();
      onPackChanged?.(packInfo);
      toast.info("Đã gỡ gói từ điển dict.db.");
      await loadList();
    } catch (err) {
      toast.error(err);
    } finally {
      installingDbPack = false;
    }
  }

  onMount(async () => {
    packInfo = await dictionaryApi.getPackInfo();
    await loadList();
  });

  $effect(() => {
    if (openPackSignal > 0) {
      showImport = true;
    }
  });
</script>

<div class="space-y-5">
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
  >
    <div class="flex items-center gap-3">
      <div class="rounded-xl bg-primary-soft p-2.5 text-primary">
        <BookA class="h-5 w-5" />
      </div>
      <div>
        <h2 class="text-sm font-bold text-ink">{t("dictionary.title")}</h2>
        <p class="text-xs text-muted">
          {t("dictionary.subtitle", { count: totalCount })}
        </p>
      </div>
    </div>

    <div class="flex items-center gap-2">
      {#if decks.length > 0}
        <Select
          options={decks.map((d) => ({ value: d.id, label: d.name }))}
          bind:value={selectedDeckId}
          prefix={t("reader.saveTo")}
          class="min-w-[180px]"
        />
      {/if}
      <button
        type="button"
        onclick={() => (showImport = !showImport)}
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-subtle"
      >
        <Download class="h-3.5 w-3.5" />
        {t("dictionary.importToggle")}
      </button>
    </div>
  </div>

  {#if showImport}
    <div
      class="space-y-4 rounded-2xl border border-line bg-surface p-4 text-xs text-ink shadow-card"
    >
      <div class="rounded-xl border border-primary/25 bg-primary-soft/40 p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Database class="h-4 w-4 text-primary" />
            <span class="font-bold text-ink">{t("dictionary.packTitle")}</span>
            {#if packInfo?.installed}
              <span class="rounded bg-teal-soft px-1.5 py-0.5 text-[10px] font-semibold text-teal">
                {t("dictionary.packInstalled", { profile: packInfo.profile ?? "custom" })}
              </span>
              {#if packInfo.needsV2Upgrade}
                <span
                  class="rounded bg-amber-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber"
                >
                  v{packInfo.schemaVersion ?? "1"} → v2
                </span>
              {:else}
                <span
                  class="rounded bg-primary-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary"
                >
                  v{packInfo.schemaVersion ?? "2"}
                </span>
              {/if}
            {:else}
              <span class="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                {t("dictionary.packNotInstalled")}
              </span>
            {/if}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingDbPack || installingDbPack}
              onclick={handleDownloadLatestPack}
              class="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <RefreshCw class="h-3.5 w-3.5 {downloadingDbPack ? 'animate-spin' : ''}" />
              {downloadingDbPack
                ? t("dictionary.packDownloading")
                : t("dictionary.packDownloadLatest")}
            </button>
            <button
              type="button"
              onclick={handleOpenReleases}
              class="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary"
            >
              <ExternalLink class="h-3.5 w-3.5" />
              {t("dictionary.packOpenReleases")}
            </button>
            <label
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 {installingDbPack ||
              downloadingDbPack
                ? 'pointer-events-none opacity-50'
                : ''}"
            >
              <Upload class="h-3.5 w-3.5" />
              {installingDbPack
                ? t("dictionary.packInstalling", { pct: installProgress })
                : t("dictionary.packInstallBtn")}
              <input
                type="file"
                accept=".db,.sqlite,.sqlite3"
                disabled={installingDbPack || downloadingDbPack}
                onchange={handleInstallDbPack}
                class="hidden"
              />
            </label>
            {#if packInfo?.installed}
              <button
                type="button"
                disabled={installingDbPack || downloadingDbPack}
                onclick={handleRemoveDbPack}
                class="inline-flex items-center gap-1 rounded-lg border border-coral/30 bg-coral-soft px-2.5 py-1.5 text-xs font-semibold text-coral hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 class="h-3.5 w-3.5" />
                {t("dictionary.packRemove")}
              </button>
            {/if}
          </div>
        </div>
        {#if packInfo?.installed}
          <p class="mt-2 text-[11px] text-ink">
            {t("dictionary.packStats", {
              words: packInfo.wordCount.toLocaleString(),
              senses: packInfo.senseCount.toLocaleString(),
              forms: packInfo.formCount.toLocaleString(),
            })}
          </p>
          {#if packInfo.attribution}
            <p class="mt-1 text-[10px] text-muted">{packInfo.attribution}</p>
          {/if}
        {:else}
          <p class="mt-1.5 text-[11px] text-muted">{t("dictionary.packHint")}</p>
        {/if}
      </div>

      <div class="border-t border-line-subtle pt-3">
        <p class="font-bold text-ink">{t("dictionary.tsvTitle")}</p>
        <p class="mt-1 font-mono text-[11px] text-muted">{t("dictionary.tsvFormat")}</p>
        <label
          class="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-subtle px-3.5 py-2 font-semibold text-ink hover:border-primary/40"
        >
          <Upload class="h-3.5 w-3.5" />
          {t("dictionary.tsvChoose")}
          <input type="file" accept=".tsv,.txt" onchange={handleFileUpload} class="hidden" />
        </label>
      </div>
    </div>
  {/if}

  <form onsubmit={handleOnlineLookup} class="flex gap-2">
    <div class="relative flex-1">
      <Search class="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        type="text"
        bind:value={query}
        oninput={loadList}
        placeholder={t("dictionary.searchPlaceholder")}
        class="w-full rounded-xl border border-line bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder-subtle-ink shadow-xs focus:border-primary focus:outline-none"
      />
    </div>
    <button
      type="submit"
      disabled={loading || !query.trim()}
      class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
    >
      <Globe class="h-3.5 w-3.5" />
      {t("dictionary.lookupOnline")}
    </button>
  </form>

  <div class="space-y-2.5">
    {#each entries as entry (entry.id)}
      <div
        class="flex items-start justify-between gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card"
      >
        <div class="min-w-0 flex-1 space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-extrabold text-ink">{entry.word}</span>
            {#if entry.cefrLevel}
              <span
                class="rounded-full border border-teal/30 bg-teal-soft px-2 py-0.5 font-mono text-[10px] font-bold text-teal"
              >
                {entry.cefrLevel}
              </span>
            {/if}
            {#if entry.goals && entry.goals.length > 0}
              {#each entry.goals as goal, gIdx (gIdx)}
                <span
                  class="rounded-full border border-violet/30 bg-violet-soft px-2 py-0.5 text-[10px] font-semibold text-violet uppercase"
                >
                  {goal}
                </span>
              {/each}
            {/if}
            {#if entry.matchedForm}
              <span
                class="rounded bg-amber-soft px-1.5 py-0.5 text-[11px] font-semibold text-amber"
              >
                ← {entry.matchedForm}
              </span>
            {/if}
            {#if entry.ipaUs}
              <span class="font-mono text-xs text-primary">US {entry.ipaUs}</span>
            {/if}
            {#if entry.ipaUk && entry.ipaUk !== entry.ipaUs}
              <span class="font-mono text-xs text-sky">UK {entry.ipaUk}</span>
            {:else if !entry.ipaUs && entry.ipa}
              <span class="font-mono text-xs text-primary">{entry.ipa}</span>
            {/if}
            {#if entry.variants.length > 0}
              <span class="text-[11px] text-muted">
                ({t("dictionary.variants", { list: entry.variants.join(", ") })})
              </span>
            {/if}
            {#if entry.sources.length > 0}
              {#each entry.sources as src, sIdx (sIdx)}
                <span class="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                  {src}
                </span>
              {/each}
            {:else}
              <span class="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                {entry.source}
              </span>
            {/if}
          </div>

          {#if entry.senses.length > 0}
            <div class="space-y-2 pt-0.5">
              {#each entry.senses as sense, senseIdx (senseIdx)}
                <div class="space-y-1 border-l-2 border-line pl-3">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span
                      class="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary"
                    >
                      {sense.pos}
                    </span>
                    {#each sense.tags as tag, tagIdx (tagIdx)}
                      <span class="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
                        {tag}
                      </span>
                    {/each}
                  </div>
                  {#if sense.definitionVi}
                    <p class="text-sm font-semibold text-teal">{sense.definitionVi}</p>
                  {/if}
                  {#if sense.definitionEn}
                    <p class="text-xs text-ink">{sense.definitionEn}</p>
                  {/if}
                  {#each sense.examples as ex, exIdx (exIdx)}
                    <p class="text-xs text-muted italic">"{ex}"</p>
                  {/each}
                  {#if sense.synonyms.length > 0 || sense.antonyms.length > 0}
                    <div class="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                      {#if sense.synonyms.length > 0}
                        <span class="text-muted">{t("dictionary.synonyms")}</span>
                        {#each sense.synonyms as syn, synIdx (synIdx)}
                          <button
                            type="button"
                            onclick={() => handleQuickSearch(syn)}
                            class="rounded bg-primary-soft px-1.5 py-0.5 font-medium text-primary hover:opacity-80"
                          >
                            {syn}
                          </button>
                        {/each}
                      {/if}
                      {#if sense.antonyms.length > 0}
                        <span class="ml-1 text-muted">{t("dictionary.antonyms")}</span>
                        {#each sense.antonyms as ant, antIdx (antIdx)}
                          <button
                            type="button"
                            onclick={() => handleQuickSearch(ant)}
                            class="rounded bg-coral-soft px-1.5 py-0.5 font-medium text-coral hover:opacity-80"
                          >
                            {ant}
                          </button>
                        {/each}
                      {/if}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {:else}
            <p class="text-sm font-semibold text-teal">
              {entry.meaningVi ?? entry.meaningEn ?? "—"}
            </p>
            {#if entry.meaningVi && entry.meaningEn}
              <p class="text-xs text-muted">{entry.meaningEn}</p>
            {/if}
            {#if entry.exampleSentence}
              <p class="text-xs text-muted italic">"{entry.exampleSentence}"</p>
            {/if}
          {/if}
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onclick={() => playWordAudio(entry.word)}
            title={t("study.speakWord")}
            class="rounded-full bg-primary-soft p-2 text-primary hover:bg-primary hover:text-primary-fg"
          >
            <Volume2 class="h-4 w-4" />
          </button>
          <button
            type="button"
            onclick={() => handleSaveCard(entry)}
            class="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:bg-primary hover:text-primary-fg"
          >
            <Plus class="h-3.5 w-3.5" />
            {t("dictionary.saveToDeck")}
          </button>
        </div>
      </div>
    {:else}
      <p class="py-10 text-center text-sm text-muted">
        {t("dictionary.empty")}
      </p>
    {/each}
  </div>
</div>
