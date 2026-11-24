<script lang="ts">
  import { Repeat } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import ShadowingBar from "$lib/features/shadowing/ShadowingBar.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { tokenizeWithSentences, type TextToken } from "./textParser";

  export interface TranscriptLine {
    startSec: number;
    text: string;
  }

  interface Props {
    videoId: string;
    transcript: TranscriptLine[];
    selectedWord?: string;
    onWordClick: (tok: TextToken, rect?: DOMRect) => void;
  }

  let { videoId, transcript, selectedWord = "", onWordClick }: Props = $props();

  let iframeEl = $state<HTMLIFrameElement | null>(null);
  let transcriptScrollEl = $state<HTMLDivElement | null>(null);
  let currentTime = $state(0);
  let autoFollow = $state(true);
  let loopSentence = $state(false);
  let playbackRate = $state<0.75 | 1 | 1.25>(1);
  let rowEls: Array<HTMLDivElement | null> = [];

  const embedSrc = $derived(
    `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&rel=0`,
  );

  const activeIndex = $derived.by(() => {
    if (transcript.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < transcript.length; i++) {
      if (transcript[i].startSec <= currentTime + 0.15) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  });

  $effect(() => {
    if (!autoFollow || activeIndex < 0) return;
    const row = rowEls[activeIndex];
    const container = transcriptScrollEl;
    if (!row || !container) return;
    const targetTop = row.offsetTop - container.clientHeight / 2 + row.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  });

  $effect(() => {
    if (!loopSentence || activeIndex < 0 || transcript.length === 0) return;
    const current = transcript[activeIndex];
    const next = transcript[activeIndex + 1];
    if (next && currentTime >= next.startSec - 0.15) {
      sendCommand("seekTo", [current.startSec, true]);
    }
  });

  function formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function sendCommand(func: string, args: unknown[] = []) {
    iframeEl?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }

  function subscribePlayerEvents() {
    iframeEl?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*");
    sendCommand("addEventListener", ["onStateChange"]);
  }

  function setSpeed(rate: 0.75 | 1 | 1.25) {
    playbackRate = rate;
    sendCommand("setPlaybackRate", [rate]);
  }

  function jumpTo(sec: number) {
    currentTime = sec;
    sendCommand("seekTo", [sec, true]);
    sendCommand("playVideo");
  }

  function playActiveSegment() {
    if (activeIndex >= 0 && transcript[activeIndex]) {
      jumpTo(transcript[activeIndex].startSec);
    } else {
      sendCommand("playVideo");
    }
  }

  function handleTranscriptClick(e: MouseEvent) {
    if ((window.getSelection()?.toString().trim().length ?? 0) > 0) return;
    const target = e.target as HTMLElement | null;
    const wordEl = target?.closest("[data-reader-word='true']") as HTMLElement | null;
    if (!wordEl) return;
    const text = wordEl.dataset.word ?? "";
    const sentence = wordEl.dataset.sent ?? "";
    if (!text) return;
    onWordClick({ text, isWord: true, sentence }, wordEl.getBoundingClientRect());
  }

  function handleWindowMessage(ev: MessageEvent) {
    if (typeof ev.data !== "string") return;
    if (!ev.origin.includes("youtube.com") && !ev.origin.includes("youtube-nocookie.com")) return;
    try {
      const msg = JSON.parse(ev.data) as {
        event?: string;
        info?: { currentTime?: number };
      };
      if (msg.event === "infoDelivery" && typeof msg.info?.currentTime === "number") {
        currentTime = msg.info.currentTime;
      }
    } catch {
      // Ignore non-JSON player messages
    }
  }

  let pollTimer: ReturnType<typeof setInterval> | null = null;

  onMount(() => {
    window.addEventListener("message", handleWindowMessage);
    pollTimer = setInterval(() => {
      if (currentTime === 0) {
        subscribePlayerEvents();
      }
    }, 1500);
  });

  onDestroy(() => {
    window.removeEventListener("message", handleWindowMessage);
    if (pollTimer) clearInterval(pollTimer);
  });
</script>

<div class="flex h-[calc(100dvh-10rem)] flex-col gap-3 md:h-[calc(100vh-8rem)]">
  <div
    class="aspect-video max-h-[36%] w-full shrink-0 overflow-hidden rounded-2xl border border-line bg-black shadow-card sm:max-h-[42%]"
  >
    <iframe
      bind:this={iframeEl}
      src={embedSrc}
      onload={subscribePlayerEvents}
      title="YouTube video player"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen
      class="h-full w-full"
    ></iframe>
  </div>

  <div class="flex min-h-0 flex-1 flex-col rounded-2xl border border-line bg-surface shadow-card">
    {#if transcript.length > 0}
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-2 text-[11px] text-muted"
      >
        <span>
          {t("reader.subtitlesCount", { count: transcript.length })} ·
          <span class="font-mono font-semibold text-primary">{formatTime(currentTime)}</span>
        </span>

        <div class="flex flex-wrap items-center gap-2">
          <div class="flex rounded-lg border border-line bg-subtle p-0.5">
            {#each [0.75, 1, 1.25] as const as spd (spd)}
              <button
                type="button"
                onclick={() => setSpeed(spd)}
                class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition {playbackRate ===
                spd
                  ? 'bg-primary text-primary-fg'
                  : 'text-muted hover:text-ink'}"
              >
                {spd}x
              </button>
            {/each}
          </div>

          <button
            type="button"
            onclick={() => (loopSentence = !loopSentence)}
            class="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition {loopSentence
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-line bg-subtle text-muted hover:text-ink'}"
          >
            <Repeat class="h-3 w-3" />
            {t("reader.loopSentence")}
          </button>

          <label class="inline-flex cursor-pointer items-center gap-1.5 select-none">
            <input type="checkbox" bind:checked={autoFollow} class="rounded border-line accent-primary" />
            {t("reader.autoFollow")}
          </label>
        </div>
      </div>
    {/if}

    <div bind:this={transcriptScrollEl} class="relative flex-1 overflow-y-auto p-4">
      {#if transcript.length === 0}
        <p class="py-8 text-center text-xs text-muted">
          {t("reader.noSubtitles")}
        </p>
      {:else}
        <div
          role="presentation"
          onclick={handleTranscriptClick}
          class="yt-transcript-list space-y-1.5"
        >
          {#each transcript as line, idx (idx)}
            {@const tokens = tokenizeWithSentences(line.text)}
            {@const isActive = idx === activeIndex}
            <div
              bind:this={rowEls[idx]}
              class="flex items-start gap-2.5 rounded-xl border-l-2 px-2.5 py-1.5 transition {isActive
                ? 'border-primary bg-primary-soft/60'
                : 'border-transparent hover:bg-subtle'}"
            >
              <button
                type="button"
                onclick={() => jumpTo(line.startSec)}
                title={t("reader.jumpToSegment")}
                class="mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold transition {isActive
                  ? 'bg-primary text-primary-fg'
                  : 'bg-subtle text-primary hover:bg-primary hover:text-primary-fg'}"
              >
                {formatTime(line.startSec)}
              </button>
              <div class="text-sm leading-relaxed {isActive ? 'font-semibold text-ink' : 'text-ink/85'}">
                {#each tokens as tok, tIdx (tIdx)}
                  {#if tok.isWord}
                    <span
                      data-reader-word="true"
                      data-word={tok.text}
                      data-sent={tok.sentence}
                      class="cursor-pointer select-text rounded px-0.5 transition hover:bg-amber-soft hover:text-ink {selectedWord ===
                      tok.text
                        ? 'bg-primary-soft text-primary font-semibold'
                        : ''}"
                    >
                      {tok.text}
                    </span>
                  {:else}
                    {tok.text}
                  {/if}
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <ShadowingBar onPlaySample={playActiveSegment} />
</div>

<style>
  .yt-transcript-list > :global(*) {
    content-visibility: auto;
    contain-intrinsic-size: auto 36px;
  }
</style>
