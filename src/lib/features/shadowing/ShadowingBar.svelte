<script lang="ts">
  import { Mic, Pause, Play, Repeat, Sparkles, Square, Trash2 } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { audioMimeFromFilename } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { invokeCmd } from "$lib/shared/tauri";

  interface Props {
    onPlaySample: () => void;
    onPauseSample?: () => void;
    sampleDurationMs?: number;
    sampleText?: string;
  }

  let { onPlaySample, onPauseSample, sampleDurationMs = 1800, sampleText = "" }: Props = $props();

  let recording = $state(false);
  let recordSec = $state(0);
  let recordedUrl = $state<string | null>(null);
  let recordedDurationSec = $state(0);
  let playbackPosSec = $state(0);
  let playingYours = $state(false);
  let playbackSpeed = $state<0.75 | 1 | 1.25>(1);
  let loopCompare = $state(false);
  let guidedPhase = $state<"idle" | "listening" | "recording">("idle");
  let comparePhase = $state<"idle" | "playingA" | "playingB">("idle");
  let micLevels = $state<number[]>([0.2, 0.35, 0.25, 0.4, 0.3, 0.45, 0.25, 0.35, 0.2, 0.3]);
  let micError = $state("");
  let usingNativeMic = $state(false);

  let mediaRecorder: MediaRecorder | null = null;
  let micStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let rafId: number | null = null;
  let chunks: Blob[] = [];
  let compareTimer: ReturnType<typeof setTimeout> | null = null;
  let guidedTimer: ReturnType<typeof setTimeout> | null = null;
  let recordTimer: ReturnType<typeof setInterval> | null = null;
  let activePlayback: HTMLAudioElement | null = null;
  let destroyed = false;

  function formatSec(sec: number): string {
    const clean = Math.max(0, Math.floor(sec));
    const m = Math.floor(clean / 60);
    const s = clean % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  const playbackProgressPct = $derived(
    recordedDurationSec > 0
      ? Math.min(100, Math.round((playbackPosSec / recordedDurationSec) * 100))
      : 0,
  );

  function stopPlayback() {
    if (activePlayback) {
      activePlayback.pause();
      activePlayback.ontimeupdate = null;
      activePlayback.onended = null;
      activePlayback = null;
    }
    playingYours = false;
    playbackPosSec = 0;
  }

  function clearCompareTimers() {
    if (compareTimer) {
      clearTimeout(compareTimer);
      compareTimer = null;
    }
    if (guidedTimer) {
      clearTimeout(guidedTimer);
      guidedTimer = null;
    }
    comparePhase = "idle";
    guidedPhase = "idle";
  }

  function cleanupUrl() {
    stopPlayback();
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      recordedUrl = null;
    }
    recordedDurationSec = 0;
  }

  function stopRecordTimers() {
    if (recordTimer) {
      clearInterval(recordTimer);
      recordTimer = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  }

  function stopMicStreamOnly() {
    if (micStream) {
      for (const tr of micStream.getTracks()) tr.stop();
      micStream = null;
    }
  }

  function startSyntheticMeter() {
    const tick = () => {
      if (!recording || destroyed) return;
      micLevels = micLevels.map((_, i) => 0.25 + (Math.sin(Date.now() / 120 + i * 0.9) + 1) * 0.35);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function startLiveAnalyser(stream: MediaStream) {
    if (typeof AudioContext === "undefined") {
      startSyntheticMeter();
      return;
    }
    try {
      const ctx = new AudioContext();
      audioCtx = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!recording || destroyed) return;
        analyser.getByteFrequencyData(data);
        micLevels = Array.from({ length: 10 }, (_, idx) => {
          const val = data[idx % data.length] ?? 0;
          return Math.max(0.15, Math.min(1, val / 180));
        });
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      startSyntheticMeter();
    }
  }

  function loadDurationFromUrl(url: string) {
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        recordedDurationSec = probe.duration;
      }
    };
  }

  async function toggleRecord() {
    if (recording) {
      stopRecordTimers();
      recording = false;
      guidedPhase = "idle";
      if (usingNativeMic) {
        usingNativeMic = false;
        try {
          const clip = await invokeCmd<{ bytes: number[]; ext: string }>("stop_mic_recording");
          if (!destroyed && clip.bytes.length > 0) {
            const blob = new Blob([new Uint8Array(clip.bytes)], {
              type: audioMimeFromFilename(`clip.${clip.ext}`),
            });
            const url = URL.createObjectURL(blob);
            recordedUrl = url;
            recordedDurationSec = Math.max(1, recordSec);
            loadDurationFromUrl(url);
          }
        } catch (err) {
          if (!destroyed) {
            micError = err instanceof Error ? err.message : t("study.micError");
          }
        }
        return;
      }
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
      }
      return;
    }

    clearCompareTimers();
    micError = "";
    cleanupUrl();
    recordSec = 0;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("getUserMedia unavailable");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      micStream = stream;
      chunks = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      mediaRecorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        stopMicStreamOnly();
        if (destroyed) return;
        const blob = new Blob(chunks, { type: "audio/webm" });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          recordedUrl = url;
          recordedDurationSec = Math.max(1, recordSec);
          loadDurationFromUrl(url);
        }
      };

      mediaRecorder.start();
      usingNativeMic = false;
      recording = true;
      startLiveAnalyser(stream);
      recordTimer = setInterval(() => {
        recordSec += 1;
      }, 1000);
    } catch {
      try {
        await invokeCmd<void>("start_mic_recording");
        usingNativeMic = true;
        recording = true;
        startSyntheticMeter();
        recordTimer = setInterval(() => {
          recordSec += 1;
        }, 1000);
      } catch (err) {
        micError = err instanceof Error ? err.message : t("study.micError");
        stopMicStreamOnly();
      }
    }
  }

  function playRecorded(onFinished?: () => void) {
    if (!recordedUrl) return;
    if (playingYours && !onFinished) {
      stopPlayback();
      return;
    }
    onPauseSample?.();
    stopPlayback();
    const audio = new Audio(recordedUrl);
    audio.playbackRate = playbackSpeed;
    activePlayback = audio;
    playingYours = true;
    audio.ontimeupdate = () => {
      playbackPosSec = audio.currentTime;
    };
    audio.onended = () => {
      if (activePlayback === audio) {
        activePlayback = null;
      }
      playingYours = false;
      playbackPosSec = 0;
      onFinished?.();
    };
    void audio.play().catch(() => {
      stopPlayback();
      onFinished?.();
    });
  }

  function setSpeed(spd: 0.75 | 1 | 1.25) {
    playbackSpeed = spd;
    if (activePlayback) {
      activePlayback.playbackRate = spd;
    }
  }

  function runCompareCycle() {
    if (!recordedUrl || destroyed) return;
    clearCompareTimers();
    comparePhase = "playingA";
    onPlaySample();
    const waitMs = Math.max(900, Math.min(8000, Math.round(sampleDurationMs)));
    compareTimer = setTimeout(() => {
      compareTimer = null;
      if (destroyed) return;
      onPauseSample?.();
      comparePhase = "playingB";
      playRecorded(() => {
        if (destroyed) return;
        if (loopCompare) {
          compareTimer = setTimeout(() => runCompareCycle(), 450);
        } else {
          comparePhase = "idle";
        }
      });
    }, waitMs);
  }

  function toggleCompareAB() {
    if (comparePhase !== "idle") {
      loopCompare = false;
      clearCompareTimers();
      stopPlayback();
      return;
    }
    runCompareCycle();
  }

  function startGuidedShadow() {
    if (recording) return;
    clearCompareTimers();
    stopPlayback();
    guidedPhase = "listening";
    onPlaySample();
    const waitMs = Math.max(900, Math.min(8000, Math.round(sampleDurationMs)));
    guidedTimer = setTimeout(() => {
      guidedTimer = null;
      if (destroyed) return;
      onPauseSample?.();
      guidedPhase = "recording";
      void toggleRecord();
    }, waitMs);
  }

  onDestroy(() => {
    destroyed = true;
    clearCompareTimers();
    stopRecordTimers();
    if (usingNativeMic) {
      usingNativeMic = false;
      void invokeCmd("stop_mic_recording").catch(() => {});
    } else if (mediaRecorder && recording) {
      mediaRecorder.stop();
    }
    stopMicStreamOnly();
    cleanupUrl();
  });
</script>

<div class="space-y-2.5 rounded-2xl border border-line bg-surface p-3 shadow-card sm:px-4 sm:py-3">
  <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
    <div class="flex items-center gap-2">
      <span class="text-xs font-bold text-ink">{t("study.shadowingTitle")}</span>
      {#if guidedPhase === "listening"}
        <span
          class="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary"
        >
          {t("study.shadowingListening")}
        </span>
      {:else if guidedPhase === "recording" || recording}
        <span class="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold text-coral">
          {t("study.shadowingSpeakNow")}
        </span>
      {/if}
    </div>

    <div class="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
      <button
        type="button"
        onclick={() => {
          clearCompareTimers();
          onPlaySample();
        }}
        class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition sm:px-2.5 sm:text-xs {comparePhase ===
        'playingA'
          ? 'border-primary bg-primary-soft text-primary'
          : 'border-line bg-subtle text-ink hover:border-primary/40'}"
      >
        <Play class="h-3 w-3 shrink-0" />
        <span class="truncate">{t("study.shadowingSample")}</span>
      </button>

      <button
        type="button"
        onclick={startGuidedShadow}
        disabled={recording || guidedPhase !== "idle"}
        class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-violet/30 bg-violet-soft px-2 py-1.5 text-[11px] font-semibold text-violet hover:opacity-90 disabled:opacity-40 sm:px-2.5 sm:text-xs"
      >
        <Sparkles class="h-3 w-3 shrink-0" />
        <span class="truncate">{t("study.shadowingAuto")}</span>
      </button>

      <button
        type="button"
        onclick={toggleRecord}
        class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs {recording
          ? 'bg-coral text-white'
          : 'border border-line bg-subtle text-ink hover:border-primary/40'}"
      >
        {#if recording}
          <Square class="h-3 w-3 shrink-0 fill-current" />
          <span class="truncate">{t("study.shadowingStop")}</span>
          <span class="font-mono text-[10px] opacity-90">{formatSec(recordSec)}</span>
        {:else}
          <Mic class="h-3 w-3 shrink-0" />
          <span class="truncate">{t("study.shadowingRecord")}</span>
        {/if}
      </button>
    </div>
  </div>

  {#if sampleText}
    <p
      class="rounded-xl border border-line-subtle bg-subtle/60 px-3 py-2 text-xs leading-relaxed text-ink italic"
    >
      "{sampleText}"
    </p>
  {/if}

  {#if recording}
    <div class="flex h-7 items-center justify-center gap-1 rounded-xl bg-coral-soft/60 px-3">
      {#each micLevels as lvl, i (i)}
        <span
          class="w-1.5 rounded-full bg-coral transition-all duration-100"
          style={`height: ${Math.round(lvl * 20)}px`}
        ></span>
      {/each}
    </div>
  {:else if recordedUrl}
    <div
      class="flex flex-col gap-2 rounded-xl border border-line-subtle bg-subtle/60 p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3 sm:py-2"
    >
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          onclick={() => playRecorded()}
          class="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition {playingYours
            ? 'bg-teal text-white'
            : 'border border-teal/30 bg-teal-soft text-teal hover:opacity-90'}"
        >
          {#if playingYours}
            <Pause class="h-3 w-3" />
          {:else}
            <Play class="h-3 w-3" />
          {/if}
          {t("study.shadowingYours")}
        </button>

        <div class="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-line-subtle">
          <div
            class="h-full rounded-full bg-teal transition-all duration-150"
            style={`width: ${playbackProgressPct}%`}
          ></div>
        </div>
        <span class="shrink-0 font-mono text-[10px] text-muted">
          {formatSec(playbackPosSec)}/{formatSec(recordedDurationSec)}
        </span>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
        <div class="flex rounded-lg border border-line bg-surface p-0.5 text-[10px]">
          {#each [0.75, 1, 1.25] as const as spd (spd)}
            <button
              type="button"
              onclick={() => setSpeed(spd)}
              class="rounded px-1.5 py-0.5 font-mono font-semibold transition {playbackSpeed === spd
                ? 'bg-primary-soft text-primary'
                : 'text-muted hover:text-ink'}"
            >
              {spd}x
            </button>
          {/each}
        </div>

        <button
          type="button"
          onclick={toggleCompareAB}
          class="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition {comparePhase !==
          'idle'
            ? 'bg-primary text-primary-fg'
            : 'bg-primary-soft text-primary hover:opacity-90'}"
        >
          <Repeat class="h-3 w-3" />
          {t("study.shadowingCompare")}
        </button>

        <button
          type="button"
          onclick={() => (loopCompare = !loopCompare)}
          class="rounded-lg border px-2 py-1 text-[11px] font-semibold transition {loopCompare
            ? 'border-primary/40 bg-primary-soft text-primary'
            : 'border-line bg-surface text-muted hover:text-ink'}"
        >
          {t("study.shadowingLoopCompare")}
        </button>

        <button
          type="button"
          onclick={() => {
            loopCompare = false;
            clearCompareTimers();
            cleanupUrl();
          }}
          title={t("common.delete")}
          class="rounded-lg p-1 text-muted hover:bg-coral-soft hover:text-coral"
        >
          <Trash2 class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  {:else}
    <p class="text-[11px] text-muted">{t("study.shadowingNoTake")}</p>
  {/if}

  {#if micError}
    <p class="text-xs text-coral">{micError}</p>
  {/if}
</div>
