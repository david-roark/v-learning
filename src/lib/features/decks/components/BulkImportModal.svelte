<script lang="ts">
  import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
  import {
    CheckCircle2,
    Download,
    FileArchive,
    FileSpreadsheet,
    Loader2,
    Upload,
    X,
  } from "@lucide/svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import { decksApi } from "$lib/features/decks/api";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { invokeCmd } from "$lib/shared/tauri";
  import { toast } from "$lib/shared/toast.svelte";
  import type { ApkgImportReport, DeckWithStats } from "$lib/shared/types";
  import { parseDelimitedText, suggestColumnMapping } from "../csvParser";

  interface Props {
    open: boolean;
    decks: DeckWithStats[];
    onClose: () => void;
    onImported: () => void;
  }

  let { open, decks, onClose, onImported }: Props = $props();

  let dragging = $state(false);
  let importing = $state(false);
  let importProgress = $state<{ done: number; total: number } | null>(null);

  let csvFileName = $state("");
  let csvRows = $state<string[][]>([]);
  let hasHeader = $state(true);
  let targetDeckId = $state("__NEW__");
  let newDeckName = $state("");

  let colWord = $state("0");
  let colMeaning = $state("1");
  let colIpa = $state("-1");
  let colExample = $state("-1");
  let colCollocations = $state("-1");
  let colTags = $state("-1");

  $effect(() => {
    if (open && !targetDeckId) {
      targetDeckId = decks.length > 0 ? decks[0].id : "__NEW__";
    }
  });

  const deckOptions = $derived([
    { value: "__NEW__", label: t("import.createNewDeck") },
    ...decks.map((d) => ({ value: d.id, label: `${d.name} (${d.totalCards})` })),
  ]);

  const maxCols = $derived(csvRows.reduce((m, r) => Math.max(m, r.length), 0));

  const columnOptions = $derived([
    { value: "-1", label: t("import.none") },
    ...Array.from({ length: maxCols }, (_, idx) => {
      const headerLabel = hasHeader && csvRows[0]?.[idx] ? `: ${csvRows[0][idx]}` : "";
      return { value: String(idx), label: `Col ${idx + 1}${headerLabel}` };
    }),
  ]);

  const dataRows = $derived(hasHeader ? csvRows.slice(1) : csvRows);
  const previewRows = $derived(dataRows.slice(0, 5));

  const validationStats = $derived.by(() => {
    const wIdx = Number(colWord);
    const mIdx = Number(colMeaning);
    if (wIdx < 0 || mIdx < 0) return { valid: 0, invalid: dataRows.length };
    let valid = 0;
    let invalid = 0;
    for (const r of dataRows) {
      if ((r[wIdx] ?? "").trim() && (r[mIdx] ?? "").trim()) valid += 1;
      else invalid += 1;
    }
    return { valid, invalid };
  });

  function resetCsv() {
    csvFileName = "";
    csvRows = [];
    hasHeader = true;
    newDeckName = "";
  }

  function downloadSampleCsv() {
    const sample = [
      "word,meaning,ipa,example,collocations,tags",
      '"ubiquitous","có mặt ở khắp mọi nơi","/juːˈbɪk.wɪ.təs/","Smartphones have become ubiquitous in modern life.","ubiquitous presence, become ubiquitous","academic, ielts"',
      '"pragmatic","thực tế, thực dụng","/præɡˈmæt.ɪk/","She took a pragmatic approach to the problem.","pragmatic approach","business, c1"',
    ].join("\n");
    const blob = new Blob(["\uFEFF" + sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vlearning-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePickApkgDialog() {
    if (importing) return;
    try {
      const selected = await openFileDialog({
        multiple: false,
        filters: [{ name: "Anki Package", extensions: ["apkg", "colpkg"] }],
      });
      if (!selected || typeof selected !== "string") return;
      importing = true;
      const base = selected.split(/[\\/]/).pop() ?? "Imported Anki Deck";
      const deckName = base.replace(/\.(apkg|colpkg)$/i, "");
      const report = await invokeCmd<ApkgImportReport>("import_apkg_from_path", {
        path: selected,
        deckName,
      });
      toast.success(
        t("import.apkgSuccess", {
          name: report.deckName,
          imported: report.imported,
          skipped: report.skipped,
        }),
      );
      onImported();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      importing = false;
    }
  }

  async function processFile(file: File) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".apkg") || lower.endsWith(".colpkg")) {
      if (file.size > 10 * 1024 * 1024) {
        toast.warning(t("import.apkgLargeHint"));
        return;
      }
      importing = true;
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const deckName = file.name.replace(/\.(apkg|colpkg)$/i, "");
        const report = await invokeCmd<ApkgImportReport>("import_apkg", {
          deckName,
          bytes: Array.from(buf),
        });
        toast.success(
          t("import.apkgSuccess", {
            name: report.deckName,
            imported: report.imported,
            skipped: report.skipped,
          }),
        );
        onImported();
        onClose();
      } catch (err) {
        toast.error(err);
      } finally {
        importing = false;
      }
      return;
    }

    const text = await file.text();
    const parsed = parseDelimitedText(text);
    if (parsed.rows.length === 0) {
      toast.error(t("import.invalidCsv"));
      return;
    }
    csvFileName = file.name;
    csvRows = parsed.rows;
    hasHeader = true;
    newDeckName = file.name.replace(/\.(csv|tsv|txt)$/i, "");
    targetDeckId = decks.length > 0 ? decks[0].id : "__NEW__";

    const suggested = suggestColumnMapping(parsed.rows[0] ?? []);
    colWord = String(suggested.word);
    colMeaning = String(suggested.meaning);
    colIpa = String(suggested.ipa);
    colExample = String(suggested.example);
    colCollocations = String(suggested.collocations);
    colTags = String(suggested.tags);
  }

  function handleFileInput(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) void processFile(file);
    input.value = "";
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) void processFile(file);
  }

  async function handleCsvImport() {
    const wIdx = Number(colWord);
    const mIdx = Number(colMeaning);
    const iIdx = Number(colIpa);
    const eIdx = Number(colExample);
    const cIdx = Number(colCollocations);
    const tIdx = Number(colTags);

    if (wIdx < 0 || mIdx < 0) {
      toast.error(t("import.needMapping"));
      return;
    }
    if (targetDeckId === "__NEW__" && !newDeckName.trim()) {
      toast.error(t("import.needDeckName"));
      return;
    }

    importing = true;
    importProgress = { done: 0, total: dataRows.length };

    try {
      let deckId = targetDeckId;
      if (deckId === "__NEW__") {
        const created = await decksApi.create({ name: newDeckName.trim() });
        deckId = created.id;
      }

      let imported = 0;
      let skipped = 0;

      for (let i = 0; i < dataRows.length; i += 1) {
        const row = dataRows[i];
        const word = (row[wIdx] ?? "").trim();
        const meaning = (row[mIdx] ?? "").trim();

        if (!word || !meaning) {
          skipped += 1;
          importProgress = { done: i + 1, total: dataRows.length };
          continue;
        }

        const ipa = iIdx >= 0 ? (row[iIdx] ?? "").trim() || undefined : undefined;
        const exampleSentence = eIdx >= 0 ? (row[eIdx] ?? "").trim() || undefined : undefined;
        const collocations =
          cIdx >= 0
            ? (row[cIdx] ?? "")
                .split(/[,;]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined;
        const tags =
          tIdx >= 0
            ? (row[tIdx] ?? "")
                .split(/[,;\s]+/)
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined;

        await notesApi.create({
          deckId,
          noteType: "vocab",
          word,
          ipa,
          meaning,
          exampleSentence,
          collocations,
          tags,
        });
        imported += 1;
        importProgress = { done: i + 1, total: dataRows.length };
      }

      toast.success(t("import.csvSuccess", { imported, skipped }));
      resetCsv();
      onImported();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      importing = false;
      importProgress = null;
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (open && !importing && e.key === "Escape") {
      onClose();
    }
  }}
/>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget && !importing) onClose();
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-line bg-surface shadow-popover"
    >
      <div class="flex items-center justify-between border-b border-line px-6 py-4">
        <div>
          <h2 class="text-base font-bold text-ink">{t("import.title")}</h2>
          <p class="text-xs text-muted">{t("import.subtitle")}</p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onclick={downloadSampleCsv}
            class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
          >
            <Download class="h-3.5 w-3.5 text-primary" />
            {t("import.downloadSample")}
          </button>
          <button
            type="button"
            disabled={importing}
            onclick={onClose}
            class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink disabled:opacity-40"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="flex-1 space-y-5 overflow-y-auto p-6">
        {#if csvRows.length === 0}
          <div class="space-y-3">
            <button
              type="button"
              disabled={importing}
              onclick={handlePickApkgDialog}
              class="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3.5 text-xs font-bold text-primary-fg shadow-card transition hover:bg-primary-hover disabled:opacity-50"
            >
              {#if importing}
                <Loader2 class="h-4 w-4 animate-spin" />
              {:else}
                <FileArchive class="h-4 w-4" />
              {/if}
              {t("import.pickApkg")}
            </button>

            <label
              ondragover={(e) => {
                e.preventDefault();
                dragging = true;
              }}
              ondragleave={() => (dragging = false)}
              ondrop={handleDrop}
              class="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition {dragging
                ? 'border-primary bg-primary-soft'
                : 'border-line bg-subtle hover:border-primary/50'}"
            >
              <div
                class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary"
              >
                {#if importing}
                  <Loader2 class="h-6 w-6 animate-spin" />
                {:else}
                  <Upload class="h-6 w-6" />
                {/if}
              </div>
              <p class="text-sm font-bold text-ink">{t("import.dropzoneTitle")}</p>
              <p class="mt-1 text-xs text-muted">{t("import.dropzoneHint")}</p>
              <input
                type="file"
                accept=".apkg,.colpkg,.csv,.tsv,.txt"
                onchange={handleFileInput}
                disabled={importing}
                class="hidden"
              />
            </label>
          </div>
        {:else}
          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-subtle px-4 py-2.5"
          >
            <div class="flex items-center gap-2 text-xs font-semibold text-ink">
              <FileSpreadsheet class="h-4 w-4 text-teal" />
              <span>{csvFileName}</span>
              <span class="text-muted">({dataRows.length})</span>
            </div>
            <button
              type="button"
              disabled={importing}
              onclick={resetCsv}
              class="text-xs font-semibold text-primary hover:underline disabled:opacity-40"
            >
              {t("common.cancel")}
            </button>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <span class="mb-1.5 block text-xs font-semibold text-ink">
                {t("import.targetDeck")}
              </span>
              <Select options={deckOptions} bind:value={targetDeckId} />
            </div>

            {#if targetDeckId === "__NEW__"}
              <div>
                <label class="mb-1.5 block text-xs font-semibold text-ink" for="csv-new-deck">
                  {t("import.newDeckName")}
                </label>
                <input
                  id="csv-new-deck"
                  type="text"
                  bind:value={newDeckName}
                  class="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            {/if}
          </div>

          <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              bind:checked={hasHeader}
              class="h-4 w-4 rounded border-line accent-primary"
            />
            {t("import.hasHeader")}
          </label>

          <div class="space-y-2.5">
            <h3 class="text-xs font-bold tracking-wider text-muted uppercase">
              {t("import.mapTitle")}
            </h3>
            <div class="grid gap-3 sm:grid-cols-3">
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colWord")}
                </span>
                <Select options={columnOptions} bind:value={colWord} />
              </div>
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colMeaning")}
                </span>
                <Select options={columnOptions} bind:value={colMeaning} />
              </div>
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colIpa")}
                </span>
                <Select options={columnOptions} bind:value={colIpa} />
              </div>
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colExample")}
                </span>
                <Select options={columnOptions} bind:value={colExample} />
              </div>
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colCollocations")}
                </span>
                <Select options={columnOptions} bind:value={colCollocations} />
              </div>
              <div>
                <span class="mb-1 block text-[11px] font-semibold text-ink">
                  {t("import.colTags")}
                </span>
                <Select options={columnOptions} bind:value={colTags} />
              </div>
            </div>
          </div>

          <!-- Validation Summary -->
          <div
            class="flex items-center gap-2 rounded-xl border border-teal/30 bg-teal-soft px-3.5 py-2.5 text-xs font-semibold text-teal"
          >
            <CheckCircle2 class="h-4 w-4 shrink-0" />
            <span>
              {t("import.validationSummary", {
                valid: validationStats.valid,
                invalid: validationStats.invalid,
              })}
            </span>
          </div>

          {#if previewRows.length > 0}
            <div class="space-y-2">
              <h3 class="text-xs font-bold tracking-wider text-muted uppercase">
                {t("import.previewTitle", { count: previewRows.length })}
              </h3>
              <div class="overflow-x-auto rounded-xl border border-line">
                <table class="w-full text-left text-xs">
                  <thead class="bg-subtle text-[11px] font-bold text-muted">
                    <tr>
                      <th class="px-3 py-2">{t("import.colWord")}</th>
                      <th class="px-3 py-2">{t("import.colMeaning")}</th>
                      <th class="px-3 py-2">{t("import.colIpa")}</th>
                      <th class="px-3 py-2">{t("import.colExample")}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-line-subtle bg-surface">
                    {#each previewRows as r, rIdx (rIdx)}
                      <tr>
                        <td class="px-3 py-2 font-semibold text-ink">
                          {Number(colWord) >= 0 ? (r[Number(colWord)] ?? "—") : "—"}
                        </td>
                        <td class="px-3 py-2 text-ink">
                          {Number(colMeaning) >= 0 ? (r[Number(colMeaning)] ?? "—") : "—"}
                        </td>
                        <td class="px-3 py-2 font-mono text-primary">
                          {Number(colIpa) >= 0 ? (r[Number(colIpa)] ?? "—") : "—"}
                        </td>
                        <td class="max-w-xs truncate px-3 py-2 text-muted">
                          {Number(colExample) >= 0 ? (r[Number(colExample)] ?? "—") : "—"}
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </div>
          {/if}
        {/if}
      </div>

      {#if csvRows.length > 0}
        <div class="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
          <button
            type="button"
            disabled={importing}
            onclick={onClose}
            class="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink disabled:opacity-40"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={importing || validationStats.valid === 0}
            onclick={handleCsvImport}
            class="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            {#if importing && importProgress}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              {t("import.importing", { done: importProgress.done, total: importProgress.total })}
            {:else}
              {t("import.startCsv", { count: validationStats.valid })}
            {/if}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}
