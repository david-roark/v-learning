<script lang="ts">
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { ChevronLeft, ChevronRight, ExternalLink, Play, Repeat, Trash2 } from "@lucide/svelte";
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
  let loopTargetIndex = $state<number | null>(null);
  let abStartSec = $state<number | null>(null);
  let abEndSec = $state<number | null>(null);
  let abLoopActive = $state(false);
  let lastLoopSeekAt = 0;
  let playbackRate = $state<0.75 | 1 | 1.25>(1);
  let rowEls: Array<HTMLDivElement | null> = [];

  const hasValidAbRange = $derived(
    abStartSec !== null && abEndSec !== null && abEndSec > abStartSec + 0.3,
  );

  const embedSrc = $derived.by(() => {
    const base = `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&rel=0&playsinline=1`;
    if (typeof window !== "undefined" && window.location.origin.startsWith("http")) {
      return `${base}&origin=${encodeURIComponent(window.location.origin)}`;
    }
    return base;
  });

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

  const activeDurationMs = $derived.by(() => {
    if (hasValidAbRange && abStartSec !== null && abEndSec !== null) {
      return Math.max(800, Math.min(18000, Math.round((abEndSec - abStartSec) * 1000)));
    }
    const idx = loopSentence && loopTargetIndex !== null ? loopTargetIndex : activeIndex;
    if (idx < 0 || transcript.length === 0) return 2200;
    const cur = transcript[idx];
    const next = transcript[idx + 1];
    if (!next) return 2800;
    return Math.max(1200, Math.min(8000, Math.round((next.startSec - cur.startSec) * 1000)));
  });

  const activeTranscriptText = $derived.by(() => {
    const idx = loopSentence && loopTargetIndex !== null ? loopTargetIndex : activeIndex;
    if (idx < 0 || transcript.length === 0) return "";
    return transcript[idx]?.text ?? "";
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
    if (abLoopActive && hasValidAbRange && abStartSec !== null && abEndSec !== null) {
      const now = Date.now();
      if (currentTime >= abEndSec - 0.08 && now - lastLoopSeekAt > 600) {
        lastLoopSeekAt = now;
        currentTime = abStartSec;
        sendCommand("seekTo", [abStartSec, true]);
        sendCommand("playVideo");
      }
      return;
    }
    if (!loopSentence || transcript.length === 0) return;
    const idx = loopTargetIndex ?? (activeIndex >= 0 ? activeIndex : 0);
    const current = transcript[idx];
    if (!current) return;
    const next = transcript[idx + 1];
    const loopEndSec = next ? next.startSec - 0.08 : current.startSec + 4.0;
    const now = Date.now();
    if (currentTime >= loopEndSec && now - lastLoopSeekAt > 600) {
      lastLoopSeekAt = now;
      currentTime = current.startSec;
      sendCommand("seekTo", [current.startSec, true]);
      sendCommand("playVideo");
    }
  });

  function setAbStart() {
    const tSec = Math.max(0, Number(currentTime.toFixed(1)));
    abStartSec = tSec;
    if (abEndSec !== null && abEndSec <= tSec + 0.3) {
      abEndSec = null;
      abLoopActive = false;
    }
  }

  function setAbEnd() {
    const tSec = Math.max(0.5, Number(currentTime.toFixed(1)));
    if (abStartSec === null || tSec <= abStartSec + 0.3) {
      abStartSec = Math.max(0, Number((tSec - 3).toFixed(1)));
    }
    abEndSec = tSec;
  }

  function clearAbRange() {
    abStartSec = null;
    abEndSec = null;
    abLoopActive = false;
  }

  function toggleLoopSentence() {
    loopSentence = !loopSentence;
    if (loopSentence) {
      loopTargetIndex = activeIndex >= 0 ? activeIndex : 0;
      lastLoopSeekAt = 0;
    } else {
      loopTargetIndex = null;
    }
  }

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

  function jumpTo(sec: number, idx?: number) {
    currentTime = sec;
    if (loopSentence && typeof idx === "number") {
      loopTargetIndex = idx;
      lastLoopSeekAt = Date.now();
    }
    sendCommand("seekTo", [sec, true]);
    sendCommand("playVideo");
  }

  function playActiveSegment() {
    if (hasValidAbRange && abStartSec !== null) {
      jumpTo(abStartSec);
      return;
    }
    const idx = loopSentence && loopTargetIndex !== null ? loopTargetIndex : activeIndex;
    if (idx >= 0 && transcript[idx]) {
      jumpTo(transcript[idx].startSec, idx);
    } else if (transcript.length > 0) {
      jumpTo(transcript[0].startSec, 0);
    } else {
      sendCommand("playVideo");
    }
  }

  function stepSegment(delta: -1 | 1) {
    if (transcript.length === 0) return;
    const base =
      loopSentence && loopTargetIndex !== null
        ? loopTargetIndex
        : activeIndex >= 0
          ? activeIndex
          : 0;
    const targetIdx = Math.max(0, Math.min(transcript.length - 1, base + delta));
    jumpTo(transcript[targetIdx].startSec, targetIdx);
  }

  async function openExternalYoutube() {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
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

  let hasReceivedDelivery = false;
  let pollAttempts = 0;

  $effect(() => {
    void videoId;
    currentTime = 0;
    loopSentence = false;
    loopTargetIndex = null;
    lastLoopSeekAt = 0;
    hasReceivedDelivery = false;
    pollAttempts = 0;
  });

  function handleWindowMessage(ev: MessageEvent) {
    if (typeof ev.data !== "string") return;
    if (!ev.origin.includes("youtube.com") && !ev.origin.includes("youtube-nocookie.com")) return;
    try {
      const msg = JSON.parse(ev.data) as {
        event?: string;
        info?: { currentTime?: number };
      };
      if (msg.event === "infoDelivery" && typeof msg.info?.currentTime === "number") {
        hasReceivedDelivery = true;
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
      if (hasReceivedDelivery || pollAttempts >= 10) {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        return;
      }
      pollAttempts += 1;
      subscribePlayerEvents();
    }, 1500);
  });

  onDestroy(() => {
    window.removeEventListener("message", handleWindowMessage);
    if (pollTimer) clearInterval(pollTimer);
  });
</script>

<div
  class="flex flex-col gap-3 lg:grid lg:h-[calc(100vh-8.5rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-stretch"
>
  <!-- Left column (Desktop): Video + Shadowing Studio -->
  <div class="flex min-w-0 flex-col gap-3">
    <div
      class="aspect-video w-full shrink-0 overflow-hidden rounded-2xl border border-line bg-black shadow-card"
    >
      <iframe
        bind:this={iframeEl}
        src={embedSrc}
        onload={subscribePlayerEvents}
        title="YouTube video player"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
        class="h-full w-full"
      ></iframe>
    </div>

    <div class="hidden lg:block">
      <ShadowingBar
        onPlaySample={playActiveSegment}
        onPauseSample={() => sendCommand("pauseVideo")}
        sampleDurationMs={activeDurationMs}
        sampleText={activeTranscriptText}
        onSpeedChange={setSpeed}
      />
    </div>
  </div>

  <!-- Right column (Desktop) / Middle (Mobile & Tablet): Transcript -->
  <div
    class="flex min-h-[260px] max-h-[46vh] min-w-0 flex-col rounded-2xl border border-line bg-surface shadow-card lg:max-h-none lg:min-h-0"
  >
    {#if transcript.length > 0}
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-3 py-2 text-[11px] text-muted sm:px-4"
      >
        <span class="shrink-0">
          {t("reader.subtitlesCount", { count: transcript.length })} ·
          <span class="font-mono font-semibold text-primary">{formatTime(currentTime)}</span>
        </span>

        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div class="flex items-center gap-0.5 rounded-lg border border-line bg-subtle p-0.5">
            <button
              type="button"
              onclick={() => stepSegment(-1)}
              title={t("reader.prevSentence")}
              class="rounded p-1 text-muted hover:bg-surface hover:text-ink"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onclick={() => stepSegment(1)}
              title={t("reader.nextSentence")}
              class="rounded p-1 text-muted hover:bg-surface hover:text-ink"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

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
            onclick={toggleLoopSentence}
            class="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition {loopSentence
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-line bg-subtle text-muted hover:text-ink'}"
          >
            <Repeat class="h-3 w-3" />
            {t("reader.loopSentence")}
          </button>

          <label class="inline-flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              bind:checked={autoFollow}
              class="rounded border-line accent-primary"
            />
            {t("reader.autoFollow")}
          </label>

          <button
            type="button"
            onclick={openExternalYoutube}
            title={t("reader.openOnYoutube")}
            class="inline-flex items-center gap-1 rounded-lg border border-line bg-subtle p-1 text-muted hover:text-primary"
          >
            <ExternalLink class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    {/if}

    <div bind:this={transcriptScrollEl} class="relative flex-1 overflow-y-auto p-3 sm:p-4">
      {#if transcript.length === 0}
        <div class="space-y-4">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2.5 text-[11px] text-muted"
          >
            <span class="font-mono font-semibold text-primary">{formatTime(currentTime)}</span>
            <div class="flex items-center gap-1.5">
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
                onclick={openExternalYoutube}
                title={t("reader.openOnYoutube")}
                class="inline-flex items-center gap-1 rounded-lg border border-line bg-subtle px-2 py-1 text-[11px] font-semibold text-muted hover:text-primary"
              >
                <ExternalLink class="h-3 w-3" />
                {t("reader.openOnYoutube")}
              </button>
            </div>
          </div>

          <div class="space-y-3 rounded-2xl border border-line-subtle bg-subtle/50 p-3.5">
            <div>
              <h4 class="text-xs font-bold text-ink">{t("reader.abTitle")}</h4>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted">{t("reader.abHint")}</p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onclick={setAbStart}
                class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition {abStartSec !==
                null
                  ? 'border-primary/40 bg-primary-soft text-primary'
                  : 'border-line bg-surface text-ink hover:border-primary/40'}"
              >
                <span>{t("reader.setA")}</span>
                {#if abStartSec !== null}
                  <span class="font-mono text-[11px]">{formatTime(abStartSec)}</span>
                {/if}
              </button>

              <button
                type="button"
                onclick={setAbEnd}
                class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition {abEndSec !==
                null
                  ? 'border-teal/40 bg-teal-soft text-teal'
                  : 'border-line bg-surface text-ink hover:border-teal/40'}"
              >
                <span>{t("reader.setB")}</span>
                {#if abEndSec !== null}
                  <span class="font-mono text-[11px]">{formatTime(abEndSec)}</span>
                {/if}
              </button>

              {#if hasValidAbRange}
                <button
                  type="button"
                  onclick={playActiveSegment}
                  class="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
                >
                  <Play class="h-3 w-3" />
                  {t("reader.playAb")}
                </button>

                <button
                  type="button"
                  onclick={() => {
                    abLoopActive = !abLoopActive;
                    if (abLoopActive) playActiveSegment();
                  }}
                  class="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition {abLoopActive
                    ? 'border-primary/40 bg-primary-soft text-primary'
                    : 'border-line bg-surface text-muted hover:text-ink'}"
                >
                  <Repeat class="h-3 w-3" />
                  {t("reader.loopAb")}
                </button>

                <button
                  type="button"
                  onclick={clearAbRange}
                  title={t("reader.clearAb")}
                  class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-2 py-1.5 text-xs text-muted hover:bg-coral-soft hover:text-coral"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              {/if}
            </div>
          </div>

          <p class="text-[11px] text-muted">{t("reader.noSubtitles")}</p>
        </div>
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
              class="flex items-start gap-2 rounded-xl border-l-2 px-2 py-1.5 transition sm:gap-2.5 sm:px-2.5 {isActive
                ? 'border-primary bg-primary-soft/60'
                : 'border-transparent hover:bg-subtle'}"
            >
              <button
                type="button"
                onclick={() => jumpTo(line.startSec, idx)}
                title={t("reader.jumpToSegment")}
                class="mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold transition {isActive
                  ? 'bg-primary text-primary-fg'
                  : 'bg-subtle text-primary hover:bg-primary hover:text-primary-fg'}"
              >
                {formatTime(line.startSec)}
              </button>
              <div
                class="min-w-0 flex-1 text-sm leading-relaxed {isActive
                  ? 'font-semibold text-ink'
                  : 'text-ink/85'}"
              >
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

  <!-- Mobile & Tablet: Shadowing Studio below transcript -->
  <div class="lg:hidden">
    <ShadowingBar
      onPlaySample={playActiveSegment}
      onPauseSample={() => sendCommand("pauseVideo")}
      sampleDurationMs={activeDurationMs}
      sampleText={activeTranscriptText}
      onSpeedChange={setSpeed}
    />
  </div>
</div>
