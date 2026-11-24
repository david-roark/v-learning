<script lang="ts">
  import { Volume2, Star } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { loadNoteImage } from "$lib/shared/media";
  import type { Card, Note } from "$lib/shared/types";

  interface Props {
    note: Note;
    card?: Card;
    revealed: boolean;
    onSpeak: (text: string) => void;
    onToggleStar?: () => void;
  }

  let { note, card, revealed, onSpeak, onToggleStar }: Props = $props();

  let imageUrl = $state<string | null>(null);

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

  const isStarred = $derived((note.tags ?? []).includes("starred"));

  const clozePrompt = $derived.by(() => {
    if (note.noteType !== "cloze" || !note.exampleSentence) {
      return note.exampleSentence ?? "";
    }
    const hint = note.word.length > 1 ? `${note.word[0]}______` : "______";
    const escaped = note.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return note.exampleSentence.replace(new RegExp(escaped, "gi"), hint);
  });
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
      {note.noteType === "cloze" ? "CLOZE" : "VOCABULARY"}
    </span>

    {#if note.noteType === "cloze" && !revealed}
      <p class="mt-2 max-w-xl text-xl leading-relaxed font-semibold text-ink">
        {clozePrompt || "______"}
      </p>
      <p class="mt-3 text-sm text-muted">
        {t("study.clozeHint", { meaning: note.meaning })}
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

      <div
        class="inline-block rounded-xl bg-teal-soft px-4 py-2 text-lg font-bold text-teal sm:text-xl"
      >
        {note.meaning}
      </div>

      {#if note.exampleSentence}
        <div
          class="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-subtle/70 px-4 py-3 text-left"
        >
          <div class="min-w-0 flex-1">
            <span class="block text-[10px] font-bold tracking-wider text-muted uppercase">
              {t("study.exampleTitle")}
            </span>
            <p class="mt-1 text-sm leading-relaxed text-ink italic">
              "{note.exampleSentence}"
            </p>
          </div>
          <button
            type="button"
            onclick={() => onSpeak(note.exampleSentence ?? "")}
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
