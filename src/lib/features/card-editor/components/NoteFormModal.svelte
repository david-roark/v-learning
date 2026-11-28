<script lang="ts">
  import { ImagePlus, Mic, Sparkles, Square, Trash2, Upload, Volume2, X } from "@lucide/svelte";
  import { onDestroy, untrack } from "svelte";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import { notesApi } from "../api";
  import {
    audioMimeFromFilename,
    optimizeAudioBlob,
    playAudioBytes,
    playWordAudio,
  } from "$lib/shared/audio";
  import RichTextEditor from "$lib/shared/components/RichTextEditor.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { compressAndResizeImage, loadNoteImage, saveNoteMedia } from "$lib/shared/media";
  import { normalizeRichValue, stripHtmlToText } from "$lib/shared/richText";
  import { invokeCmd } from "$lib/shared/tauri";
  import { toast } from "$lib/shared/toast.svelte";
  import type { Note, NoteType } from "$lib/shared/types";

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

  let existingImageUrl = $state<string | null>(null);
  let pendingImage = $state<{
    bytes: Uint8Array;
    ext: string;
    previewUrl: string;
    originalBytes: number;
    width: number;
    height: number;
  } | null>(null);
  let imageCleared = $state(false);
  let optimizingImage = $state(false);

  let pendingAudio = $state<{ bytes: Uint8Array; ext: string } | null>(null);
  let audioCleared = $state(false);
  let optimizingAudio = $state(false);
  let recording = $state(false);
  let usingNativeMic = $state(false);

  let recorder: MediaRecorder | null = null;
  let micStream: MediaStream | null = null;
  let imageInputEl = $state<HTMLInputElement | null>(null);
  let audioInputEl = $state<HTMLInputElement | null>(null);
  let lastInitKey = "";

  const activeImagePreview = $derived(
    pendingImage?.previewUrl ?? (imageCleared ? null : existingImageUrl),
  );
  const hasAudio = $derived(
    Boolean(pendingAudio || (!audioCleared && editNote?.audioPath)),
  );

  function stopMicStream() {
    if (usingNativeMic) {
      usingNativeMic = false;
      recording = false;
      void invokeCmd<{ bytes: number[]; ext: string }>("stop_mic_recording")
        .then((clip) => {
          if (clip.bytes.length > 0) {
            pendingAudio = { bytes: new Uint8Array(clip.bytes), ext: clip.ext };
            audioCleared = false;
          }
        })
        .catch(() => {});
      return;
    }
    if (recorder && recorder.state === "recording") {
      recorder.stop();
    }
    recorder = null;
    if (micStream) {
      for (const track of micStream.getTracks()) track.stop();
      micStream = null;
    }
    recording = false;
  }

  $effect(() => {
    const initKey = open ? (editNote?.id ?? "__NEW__") : "__CLOSED__";
    if (initKey === lastInitKey) return;
    lastInitKey = initKey;

    let cancelled = false;
    untrack(() => {
      if (open && editNote) {
        noteType = editNote.noteType;
        word = editNote.word;
        ipa = editNote.ipa ?? "";
        meaning = editNote.meaning;
        exampleSentence = editNote.exampleSentence ?? "";
        collocationsText = editNote.collocations.join(", ");
        tags = [...(editNote.tags ?? [])];
        pendingImage = null;
        imageCleared = false;
        pendingAudio = null;
        audioCleared = false;
        existingImageUrl = null;
        if (editNote.imagePath) {
          void loadNoteImage(editNote.imagePath).then((url) => {
            if (!cancelled) existingImageUrl = url;
          });
        }
      } else if (open && !editNote) {
        tags = [];
        existingImageUrl = null;
        pendingImage = null;
        imageCleared = false;
        pendingAudio = null;
        audioCleared = false;
      }
    });
    return () => {
      cancelled = true;
    };
  });

  onDestroy(() => {
    stopMicStream();
  });

  function formatKb(bytesLen: number): string {
    return `${Math.max(1, Math.round(bytesLen / 1024))} KB`;
  }

  async function processImageBlob(blob: Blob) {
    optimizingImage = true;
    try {
      const next = await compressAndResizeImage(blob, 800, 0.8);
      pendingImage = next;
      imageCleared = false;
    } catch (err) {
      toast.error(err);
    } finally {
      optimizingImage = false;
    }
  }

  function handleImageSelect(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) void processImageBlob(file);
  }

  function handleModalPaste(e: ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          void processImageBlob(blob);
          return;
        }
      }
    }
  }

  async function handleAudioSelect(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    optimizingAudio = true;
    try {
      const ext = file.name.split(".").pop() ?? "mp3";
      pendingAudio = await optimizeAudioBlob(file, ext);
      audioCleared = false;
    } catch (err) {
      toast.error(err);
    } finally {
      optimizingAudio = false;
    }
  }

  async function toggleRecordAudio() {
    if (recording) {
      stopMicStream();
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("getUserMedia unavailable");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, sampleRate: 24000, echoCancellation: true, noiseSuppression: true },
      });
      micStream = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (bytes.byteLength > 0) {
          pendingAudio = { bytes, ext: "webm" };
          audioCleared = false;
        }
        if (micStream) {
          for (const track of micStream.getTracks()) track.stop();
          micStream = null;
        }
        recording = false;
      };
      recorder = rec;
      rec.start();
      usingNativeMic = false;
      recording = true;
    } catch {
      try {
        await invokeCmd<void>("start_mic_recording");
        usingNativeMic = true;
        recording = true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("study.micError"));
        stopMicStream();
      }
    }
  }

  function handlePreviewAudio() {
    if (pendingAudio) {
      void playAudioBytes(
        pendingAudio.bytes,
        1.0,
        audioMimeFromFilename(`clip.${pendingAudio.ext}`),
      );
    } else if (!audioCleared && editNote?.audioPath) {
      void playWordAudio(word.trim() || editNote.word, undefined, 1.0, editNote.audioPath);
    }
  }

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
      if (!stripHtmlToText(meaning).trim()) {
        meaning = entry.meaningVi ?? entry.meaningEn ?? "";
      }
      if (entry.exampleSentence && !stripHtmlToText(exampleSentence).trim()) {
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
    pendingImage = null;
    imageCleared = false;
    pendingAudio = null;
    audioCleared = false;
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    const cleanMeaning = normalizeRichValue(meaning);
    const cleanExample = normalizeRichValue(exampleSentence);
    if (!word.trim() || !stripHtmlToText(cleanMeaning).trim()) {
      toast.error(t("notes.validationRequired"));
      return;
    }

    if (tagInput.trim()) {
      addTagFromInput();
    }
    if (recording) stopMicStream();

    saving = true;
    try {
      const collocations = collocationsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      let resolvedImagePath: string | undefined;
      if (pendingImage) {
        resolvedImagePath = await saveNoteMedia(pendingImage.ext, pendingImage.bytes);
      } else if (editNote && imageCleared) {
        resolvedImagePath = "";
      }

      let resolvedAudioPath: string | undefined;
      if (pendingAudio) {
        resolvedAudioPath = await saveNoteMedia(pendingAudio.ext, pendingAudio.bytes);
      } else if (editNote && audioCleared) {
        resolvedAudioPath = "";
      }

      if (editNote) {
        await notesApi.update({
          id: editNote.id,
          word: word.trim(),
          ipa: ipa.trim() || undefined,
          meaning: cleanMeaning,
          exampleSentence: cleanExample || undefined,
          collocations,
          audioPath: resolvedAudioPath,
          imagePath: resolvedImagePath,
          tags,
        });
        toast.success(t("notes.updatedToast"));
        onSaved({
          ...editNote,
          word: word.trim(),
          ipa: ipa.trim() || null,
          meaning: cleanMeaning,
          exampleSentence: cleanExample || null,
          collocations,
          audioPath:
            resolvedAudioPath === ""
              ? null
              : (resolvedAudioPath ?? editNote.audioPath),
          imagePath:
            resolvedImagePath === ""
              ? null
              : (resolvedImagePath ?? editNote.imagePath),
          tags,
        });
        onClose();
      } else {
        await notesApi.create({
          deckId,
          noteType,
          word: word.trim(),
          ipa: ipa.trim() || undefined,
          meaning: cleanMeaning,
          exampleSentence: cleanExample || undefined,
          collocations,
          audioPath: resolvedAudioPath,
          imagePath: resolvedImagePath,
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
      if (e.target === e.currentTarget) {
        stopMicStream();
        onClose();
      }
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      onpaste={handleModalPaste}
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
          onclick={() => {
            stopMicStream();
            onClose();
          }}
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
          <RichTextEditor
            id="note-meaning"
            compact
            bind:value={meaning}
            placeholder="có mặt ở khắp mọi nơi"
          />
        </div>

        <div>
          <label class="mb-1 block text-xs font-semibold text-ink" for="note-example">
            {t("notes.exampleLabel")}
          </label>
          <RichTextEditor
            id="note-example"
            compact
            bind:value={exampleSentence}
            placeholder="Smartphones have become ubiquitous in modern life."
          />
        </div>

        <!-- Offline Image & Audio -->
        <div class="space-y-2 rounded-xl border border-line-subtle bg-subtle/50 p-3">
          <span class="block text-xs font-semibold text-ink">{t("notes.mediaLabel")}</span>

          <div class="flex flex-wrap items-center gap-2">
            <input
              bind:this={imageInputEl}
              type="file"
              accept="image/*"
              onchange={handleImageSelect}
              class="hidden"
            />
            <button
              type="button"
              disabled={optimizingImage}
              onclick={() => imageInputEl?.click()}
              class="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 disabled:opacity-50"
            >
              <ImagePlus class="h-3.5 w-3.5 text-primary" />
              {optimizingImage ? t("notes.optimizingMedia") : t("notes.addImage")}
            </button>
            <span class="text-[11px] text-muted">{t("notes.pasteImageHint")}</span>
          </div>

          {#if activeImagePreview}
            <div class="relative inline-block">
              <img
                src={activeImagePreview}
                alt={word || "preview"}
                class="max-h-32 rounded-xl border border-line bg-surface object-contain"
              />
              {#if pendingImage}
                <span
                  class="mt-1 inline-block rounded bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-teal border border-line-subtle"
                >
                  {pendingImage.ext.toUpperCase()} · {pendingImage.width}×{pendingImage.height} · {formatKb(
                    pendingImage.originalBytes,
                  )} → {formatKb(pendingImage.bytes.byteLength)}
                </span>
              {/if}
              <button
                type="button"
                onclick={() => {
                  pendingImage = null;
                  imageCleared = true;
                }}
                class="absolute -top-2 -right-2 rounded-full border border-line bg-surface p-1 text-coral shadow-xs hover:bg-coral-soft"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          {/if}

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <input
              bind:this={audioInputEl}
              type="file"
              accept="audio/*"
              onchange={handleAudioSelect}
              class="hidden"
            />
            <button
              type="button"
              onclick={toggleRecordAudio}
              class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition {recording
                ? 'border-coral bg-coral-soft text-coral'
                : 'border-line bg-surface text-ink hover:border-primary/40'}"
            >
              {#if recording}
                <Square class="h-3 w-3 fill-current" />
                {t("notes.stopRecording")}
              {:else}
                <Mic class="h-3.5 w-3.5 text-primary" />
                {t("notes.recordAudio")}
              {/if}
            </button>

            <button
              type="button"
              disabled={optimizingAudio}
              onclick={() => audioInputEl?.click()}
              class="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 disabled:opacity-50"
            >
              <Upload class="h-3.5 w-3.5 text-muted" />
              {optimizingAudio ? t("notes.optimizingMedia") : t("notes.uploadAudio")}
            </button>

            {#if hasAudio}
              <button
                type="button"
                onclick={handlePreviewAudio}
                class="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-fg"
              >
                <Volume2 class="h-3.5 w-3.5" />
                {t("notes.playAudio")}
                {#if pendingAudio}
                  <span class="font-mono text-[10px] opacity-80">
                    ({formatKb(pendingAudio.bytes.byteLength)})
                  </span>
                {/if}
              </button>
              <button
                type="button"
                onclick={() => {
                  pendingAudio = null;
                  audioCleared = true;
                }}
                class="rounded-lg p-1.5 text-coral hover:bg-coral-soft"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            {/if}
          </div>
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
            onclick={() => {
              stopMicStream();
              onClose();
            }}
            class="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
          >
            {t("common.close")}
          </button>
          <button
            type="submit"
            disabled={saving || optimizingImage || optimizingAudio}
            class="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            {saving ? t("common.saving") : editNote ? t("notes.saveChanges") : t("notes.addCard")}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
