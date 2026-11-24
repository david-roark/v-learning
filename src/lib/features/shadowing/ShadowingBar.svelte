<script lang="ts">
  import { Mic, Play, Repeat, Square } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";

  interface Props {
    onPlaySample: () => void;
  }

  let { onPlaySample }: Props = $props();

  let recording = $state(false);
  let recordedUrl = $state<string | null>(null);
  let micError = $state("");

  let mediaRecorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let compareTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  function cleanupUrl() {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      recordedUrl = null;
    }
  }

  async function toggleRecord() {
    if (recording) {
      mediaRecorder?.stop();
      recording = false;
      return;
    }

    micError = "";
    cleanupUrl();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      mediaRecorder = new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (destroyed) return;
        const blob = new Blob(chunks, { type: "audio/webm" });
        recordedUrl = URL.createObjectURL(blob);
      };

      mediaRecorder.start();
      recording = true;
    } catch {
      micError = t("study.micError");
    }
  }

  function playRecorded() {
    if (!recordedUrl) return;
    const audio = new Audio(recordedUrl);
    void audio.play();
  }

  function compareAB() {
    if (compareTimer) clearTimeout(compareTimer);
    onPlaySample();
    if (recordedUrl) {
      compareTimer = setTimeout(() => {
        compareTimer = null;
        if (!destroyed) playRecorded();
      }, 1400);
    }
  }

  onDestroy(() => {
    destroyed = true;
    if (compareTimer) clearTimeout(compareTimer);
    if (mediaRecorder && recording) {
      mediaRecorder.stop();
    }
    cleanupUrl();
  });
</script>

<div class="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <span class="text-xs font-semibold text-muted">{t("study.shadowingTitle")}</span>

    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onclick={onPlaySample}
        class="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary/40"
      >
        <Play class="h-3 w-3" />
        {t("study.shadowingSample")}
      </button>

      <button
        type="button"
        onclick={toggleRecord}
        class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition {recording
          ? 'bg-coral text-white animate-pulse'
          : 'border border-line bg-subtle text-ink hover:border-primary/40'}"
      >
        {#if recording}
          <Square class="h-3 w-3" />
          {t("study.shadowingStop")}
        {:else}
          <Mic class="h-3 w-3" />
          {t("study.shadowingRecord")}
        {/if}
      </button>

      {#if recordedUrl}
        <button
          type="button"
          onclick={playRecorded}
          class="inline-flex items-center gap-1 rounded-xl border border-teal/30 bg-teal-soft px-2.5 py-1.5 text-xs font-semibold text-teal hover:opacity-90"
        >
          <Play class="h-3 w-3" />
          {t("study.shadowingYours")}
        </button>

        <button
          type="button"
          onclick={compareAB}
          class="inline-flex items-center gap-1 rounded-xl bg-primary-soft px-2.5 py-1.5 text-xs font-semibold text-primary hover:opacity-90"
        >
          <Repeat class="h-3 w-3" />
          {t("study.shadowingCompare")}
        </button>
      {/if}
    </div>
  </div>

  {#if micError}
    <p class="mt-2 text-xs text-coral">{micError}</p>
  {/if}
</div>
