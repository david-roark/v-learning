<script lang="ts">
  import { Check, Star, Volume2, X } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { loadNoteImage } from "$lib/shared/media";
  import { sanitizeRichHtml, stripHtmlToText } from "$lib/shared/richText";
  import type { Card, FlashcardStudyMode, Note } from "$lib/shared/types";

  interface Props {
    note: Note;
    card?: Card;
    revealed: boolean;
    studyMode?: FlashcardStudyMode;
    onSpeak: (text: string) => void;
    onToggleStar?: () => void;
    onReveal?: () => void;
  }

  let {
    note,
    card,
    revealed,
    studyMode = "recognition",
    onSpeak,
    onToggleStar,
    onReveal,
  }: Props = $props();

  let imageUrl = $state<string | null>(null);
  let typedAnswer = $state("");
  let typedChecked = $state(false);
  let typedCorrect = $state(false);

  $effect(() => {
    const path = note.imagePath;
    let cancelled = false;
    imageUrl = null;
    if (path) {
      void loadNoteImage(path).then((url) => {
        if (!cancelled) imageUrl = url;
      });
    }
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    void note.id;
    void studyMode;
    typedAnswer = "";
    typedChecked = false;
    typedCorrect = false;
  });

  const isStarred = $derived((note.tags ?? []).includes("starred"));
  const safeMeaningHtml = $derived(sanitizeRichHtml(note.meaning));
  const safeExampleHtml = $derived(
    note.exampleSentence ? sanitizeRichHtml(note.exampleSentence) : "",
  );
  const plainExample = $derived(note.exampleSentence ? stripHtmlToText(note.exampleSentence) : "");

  const clozePrompt = $derived.by(() => {
    if (!plainExample) return "";
    const hint = note.word.length > 1 ? `${note.word[0]}______` : "______";
    const escaped = note.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return plainExample.replace(new RegExp(escaped, "gi"), hint);
  });

  function checkTypedAnswer(e: Event) {
    e.preventDefault();
    if (!typedAnswer.trim() || typedChecked) return;
    typedChecked = true;
    typedCorrect = typedAnswer.trim().toLowerCase() === note.word.trim().toLowerCase();
    if (!revealed) onReveal?.();
  }
</script>

<div
  class="relative flex min-h-[330px] flex-col justify-between rounded-3xl border border-line bg-surface p-7 shadow-card sm:p-9"
>
  {#if onToggleStar}
    <button
      type="button"
      onclick={onToggleStar}
      title={t("study.starWord")}
      class="absolute top-5 right-5 rounded-xl p-2 transition {isStarred
        ? 'bg-amber-soft text-amber'
        : 'text-subtle-ink hover:bg-subtle hover:text-ink'}"
    >
      <Star class="h-4 w-4 {isStarred ? 'fill-current' : ''}" />
    </button>
  {/if}

  <!-- Front -->
  <div class="flex flex-col items-center text-center">
    <span
      class="mb-4 rounded-full bg-subtle px-3 py-1 text-[10px] font-bold tracking-widest text-muted uppercase"
    >
      {#if studyMode === "reverse"}
        {t("study.modeReverse")}
      {:else if studyMode === "typing"}
        {t("study.modeTyping")}
      {:else if note.noteType === "cloze"}
        CLOZE
      {:else}
        VOCABULARY
      {/if}
    </span>

    {#if studyMode === "reverse" || studyMode === "typing"}
      {#if imageUrl && !revealed}
        <img
          src={imageUrl}
          alt="hint"
          class="mx-auto mb-4 max-h-40 max-w-full rounded-2xl border border-line-subtle bg-subtle/40 object-contain shadow-xs"
        />
      {/if}
      <div
        class="inline-block rounded-xl bg-teal-soft px-4 py-2 text-lg font-bold text-teal sm:text-xl"
      >
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html safeMeaningHtml}
      </div>

      {#if studyMode === "typing"}
        {#if clozePrompt && !revealed}
          <p class="mt-3 max-w-xl text-sm leading-relaxed text-ink italic">
            "{clozePrompt}"
          </p>
        {/if}

        <form onsubmit={checkTypedAnswer} class="mt-4 flex w-full max-w-md items-center gap-2">
          <input
            type="text"
            bind:value={typedAnswer}
            disabled={typedChecked || revealed}
            placeholder={t("study.typeWordPlaceholder")}
            class="flex-1 rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-center text-sm font-semibold text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none disabled:opacity-75"
          />
          {#if !typedChecked && !revealed}
            <button
              type="submit"
              disabled={!typedAnswer.trim()}
              class="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
            >
              {t("study.check")}
            </button>
          {/if}
        </form>

        {#if typedChecked}
          <div
            class="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold {typedCorrect
              ? 'bg-teal-soft text-teal'
              : 'bg-coral-soft text-coral'}"
          >
            {#if typedCorrect}
              <Check class="h-3.5 w-3.5" />
              {t("study.typingCorrect")}
            {:else}
              <X class="h-3.5 w-3.5" />
              {t("study.typingWrong", { word: note.word })}
            {/if}
          </div>
        {/if}
      {/if}
    {:else if note.noteType === "cloze" && !revealed}
      <p class="mt-2 max-w-xl text-xl leading-relaxed font-semibold text-ink">
        {clozePrompt || "______"}
      </p>
      <p class="mt-3 text-sm text-muted">
        {t("study.clozeHint", { meaning: stripHtmlToText(note.meaning) })}
      </p>
    {:else}
      <div class="flex items-center gap-3">
        <h2 class="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{note.word}</h2>
        <button
          type="button"
          onclick={() => onSpeak(note.word)}
          title={t("study.speakWord")}
          class="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary transition hover:bg-primary hover:text-primary-fg"
        >
          <Volume2 class="h-4 w-4" />
        </button>
      </div>

      {#if note.ipa}
        <p class="mt-2 rounded-lg bg-subtle px-3 py-1 font-mono text-xs font-medium text-muted">
          {note.ipa}
        </p>
      {/if}
    {/if}
  </div>

  <!-- Back -->
  {#if revealed}
    <div class="mt-7 border-t border-dashed border-line pt-6 text-center">
      {#if imageUrl}
        <img
          src={imageUrl}
          alt={note.word}
          class="mx-auto mb-4 max-h-52 max-w-full rounded-2xl border border-line-subtle bg-subtle/40 object-contain shadow-xs"
        />
      {/if}

      {#if studyMode === "reverse" || studyMode === "typing"}
        <div class="flex items-center justify-center gap-3">
          <h2 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{note.word}</h2>
          <button
            type="button"
            onclick={() => onSpeak(note.word)}
            title={t("study.speakWord")}
            class="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary transition hover:bg-primary hover:text-primary-fg"
          >
            <Volume2 class="h-4 w-4" />
          </button>
        </div>
        {#if note.ipa}
          <p
            class="mt-2 inline-block rounded-lg bg-subtle px-3 py-1 font-mono text-xs font-medium text-muted"
          >
            {note.ipa}
          </p>
        {/if}
      {:else}
        <div
          class="inline-block rounded-xl bg-teal-soft px-4 py-2 text-lg font-bold text-teal sm:text-xl"
        >
          <!-- eslint-disable-next-line svelte/no-at-html-tags -->
          {@html safeMeaningHtml}
        </div>
      {/if}

      {#if safeExampleHtml}
        <div
          class="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-subtle/70 px-4 py-3 text-left"
        >
          <div class="min-w-0 flex-1">
            <span class="block text-[10px] font-bold tracking-wider text-muted uppercase">
              {t("study.exampleTitle")}
            </span>
            <p class="mt-1 text-sm leading-relaxed text-ink italic">
              <!-- eslint-disable-next-line svelte/no-at-html-tags -->
              "{@html safeExampleHtml}"
            </p>
          </div>
          <button
            type="button"
            onclick={() => onSpeak(plainExample)}
            title={t("study.speakExample")}
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-primary/40 hover:text-primary"
          >
            <Volume2 class="h-3.5 w-3.5" />
          </button>
        </div>
      {/if}

      {#if note.collocations.length > 0}
        <div class="mt-4 flex flex-wrap justify-center gap-1.5">
          {#each note.collocations as coll, idx (idx)}
            <span
              class="rounded-full border border-line-subtle bg-subtle px-2.5 py-1 text-xs font-medium text-ink"
            >
              {coll}
            </span>
          {/each}
        </div>
      {/if}

      {#if card}
        <p class="mt-5 font-mono text-[11px] text-subtle-ink">
          {t("study.fsrsMeta", {
            difficulty: card.difficulty.toFixed(1),
            stability: Math.round(card.stability),
            reps: card.reps,
          })}
        </p>
      {/if}
    </div>
  {/if}
</div>
