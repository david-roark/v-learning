<script lang="ts">
  import { Sparkles, Volume2, X } from "@lucide/svelte";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import { playWordAudio } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import type { Note, NoteType } from "$lib/shared/types";
  import { notesApi } from "../api";

  interface Props {
    open: boolean;
    deckId: string;
    deckName: string;
    editNote?: Note | null;
    onClose: () => void;
    onSaved: (updated?: Note) => void;
  }

  let { open, deckId, deckName, editNote = null, onClose, onSaved }: Props = $props();

  let noteType = $state<NoteType>("vocab");
  let word = $state("");
  let ipa = $state("");
  let meaning = $state("");
  let exampleSentence = $state("");
  let collocationsText = $state("");
  let tags = $state<string[]>([]);
  let tagInput = $state("");
  let saving = $state(false);
  let lookingUp = $state(false);

  $effect(() => {
    if (open && editNote) {
      noteType = editNote.noteType;
      word = editNote.word;
      ipa = editNote.ipa ?? "";
      meaning = editNote.meaning;
      exampleSentence = editNote.exampleSentence ?? "";
      collocationsText = editNote.collocations.join(", ");
      tags = [...(editNote.tags ?? [])];
    } else if (open && !editNote) {
      tags = [];
    }
  });

  function addTagFromInput() {
    const clean = tagInput.trim().replace(/^#/, "");
    if (clean && !tags.includes(clean)) {
      tags = [...tags, clean];
    }
    tagInput = "";
  }

  function handleTagKeydown(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTagFromInput();
    }
  }

  function removeTag(tag: string) {
    tags = tags.filter((item) => item !== tag);
  }

  async function handleAutoFill() {
    if (!word.trim() || lookingUp) return;
    lookingUp = true;
    try {
      const [entry, colls] = await Promise.all([
        dictionaryApi.lookup(word.trim()),
        dictionaryApi.collocations(word.trim()).catch(() => []),
      ]);
      if (entry.ipa && !ipa.trim()) ipa = entry.ipa;
      if (!meaning.trim()) {
        meaning = entry.meaningVi ?? entry.meaningEn ?? "";
      }
      if (entry.exampleSentence && !exampleSentence.trim()) {
        exampleSentence = entry.exampleSentence;
      }
      if (colls.length > 0 && !collocationsText.trim()) {
        collocationsText = colls.join(", ");
      }
    } catch (err) {
      toast.error(err);
    } finally {
      lookingUp = false;
    }
  }

  function resetForm() {
    word = "";
    ipa = "";
    meaning = "";
    exampleSentence = "";
    collocationsText = "";
    tags = [];
    tagInput = "";
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!word.trim() || !meaning.trim()) {
      toast.error(t("notes.validationRequired"));
      return;
    }

    if (tagInput.trim()) {
      addTagFromInput();
    }

    saving = true;
    try {
      const collocations = collocationsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      if (editNote) {
        await notesApi.update({
          id: editNote.id,
          word: word.trim(),
          ipa: ipa.trim() || undefined,
          meaning: meaning.trim(),
          exampleSentence: exampleSentence.trim() || undefined,
          collocations,
          tags,
        });
        toast.success(t("notes.updatedToast"));
        onSaved({
          ...editNote,
          word: word.trim(),
          ipa: ipa.trim() || null,
          meaning: meaning.trim(),
          exampleSentence: exampleSentence.trim() || null,
          collocations,
          tags,
        });
        onClose();
      } else {
        await notesApi.create({
          deckId,
          noteType,
          word: word.trim(),
          ipa: ipa.trim() || undefined,
          meaning: meaning.trim(),
          exampleSentence: exampleSentence.trim() || undefined,
          collocations,
          tags,
        });
        toast.success(t("notes.addedToast", { word: word.trim(), deck: deckName }));
        resetForm();
        onSaved();
      }
    } catch (err) {
      toast.error(err);
    } finally {
      saving = false;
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
      class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-popover"
    >
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-lg font-bold text-ink">
          {editNote
            ? t("notes.editModalTitle", { name: deckName })
            : t("notes.createModalTitle", { name: deckName })}
        </h2>
        <button
          type="button"
          onclick={onClose}
          class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <form onsubmit={handleSubmit} class="space-y-3.5">
        {#if !editNote}
          <div class="flex gap-1.5 rounded-xl border border-line bg-subtle p-1">
            <button
              type="button"
              onclick={() => (noteType = "vocab")}
              class="flex-1 rounded-lg py-1.5 text-xs font-semibold transition {noteType === 'vocab'
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'text-muted hover:text-ink'}"
            >
              {t("notes.typeVocab")}
            </button>
            <button
              type="button"
              onclick={() => (noteType = "cloze")}
              class="flex-1 rounded-lg py-1.5 text-xs font-semibold transition {noteType === 'cloze'
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'text-muted hover:text-ink'}"
            >
              {t("notes.typeCloze")}
            </button>
          </div>
        {/if}

        <div class="grid grid-cols-3 gap-3">
          <div class="col-span-2">
            <div class="mb-1 flex items-center justify-between">
              <label class="block text-xs font-semibold text-ink" for="note-word">
                {t("notes.wordLabel")}
              </label>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onclick={() => word.trim() && playWordAudio(word.trim())}
                  disabled={!word.trim()}
                  title={t("study.speakWord")}
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-primary disabled:opacity-40"
                >
                  <Volume2 class="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onclick={handleAutoFill}
                  disabled={lookingUp || !word.trim()}
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-40"
                >
                  <Sparkles class="h-3 w-3" />
                  {lookingUp ? "..." : "Auto-fill"}
                </button>
              </div>
            </div>
            <input
              id="note-word"
              type="text"
              bind:value={word}
              placeholder="e.g. ubiquitous"
              class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label class="mb-1 block text-xs font-semibold text-ink" for="note-ipa">
              {t("notes.ipaLabel")}
            </label>
            <input
              id="note-ipa"
              type="text"
              bind:value={ipa}
              placeholder="/juːˈbɪk.wɪ.təs/"
              class="w-full rounded-xl border border-line bg-subtle px-3 py-2 font-mono text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label class="mb-1 block text-xs font-semibold text-ink" for="note-meaning">
            {t("notes.meaningLabel")}
          </label>
          <input
            id="note-meaning"
            type="text"
            bind:value={meaning}
            placeholder="có mặt ở khắp mọi nơi"
            class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1 block text-xs font-semibold text-ink" for="note-example">
            {t("notes.exampleLabel")}
          </label>
          <textarea
            id="note-example"
            rows="2"
            bind:value={exampleSentence}
            placeholder="Smartphones have become ubiquitous in modern life."
            class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          ></textarea>
        </div>

        <div>
          <label class="mb-1 block text-xs font-semibold text-ink" for="note-colloc">
            {t("notes.collocationsLabel")}
          </label>
          <input
            id="note-colloc"
            type="text"
            bind:value={collocationsText}
            placeholder="become ubiquitous, ubiquitous presence"
            class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1 block text-xs font-semibold text-ink" for="note-tags">
            {t("notes.tagsLabel")}
          </label>
          {#if tags.length > 0}
            <div class="mb-2 flex flex-wrap gap-1.5">
              {#each tags as tg (tg)}
                <span
                  class="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                >
                  #{tg}
                  <button
                    type="button"
                    onclick={() => removeTag(tg)}
                    class="rounded-full hover:text-coral"
                  >
                    <X class="h-3 w-3" />
                  </button>
                </span>
              {/each}
            </div>
          {/if}
          <input
            id="note-tags"
            type="text"
            bind:value={tagInput}
            onkeydown={handleTagKeydown}
            onblur={addTagFromInput}
            placeholder={t("notes.tagsPlaceholder")}
            class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onclick={onClose}
            class="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
          >
            {t("common.close")}
          </button>
          <button
            type="submit"
            disabled={saving}
            class="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            {saving ? t("common.saving") : editNote ? t("notes.saveChanges") : t("notes.addCard")}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
