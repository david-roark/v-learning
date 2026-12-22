<script lang="ts">
  import {
    CheckCircle2,
    Eye,
    EyeOff,
    Gauge,
    Mic,
    Pause,
    Play,
    Repeat,
    Sparkles,
    Square,
    Trash2,
    Volume2,
  } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { computeDictationDiff, type DictationResult } from "$lib/features/dictation/diff";
  import { audioMimeFromFilename } from "$lib/shared/audio";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { invokeCmd } from "$lib/shared/tauri";
  import {
    computePaceMetrics,
    computeTimeDomainRms,
    createVadState,
    estimateSpeechDurationMs,
    extractWaveformPeaks,
    stepVadState,
    type PaceMetrics,
  } from "./audioUtils";

  import {
    analyzeSoloPitch,
    compareProsody,
    decodeBlobToPcm,
    type ProsodyComparison,
    type SoloPitchSummary,
  } from "./prosodyAnalysis";

  interface Props {
    onPlaySample: () => void;
    onPauseSample?: () => void;
    sampleDurationMs?: number;
    sampleText?: string;
    onSpeedChange?: (speed: 0.75 | 1 | 1.25) => void;
    getSampleAudioBlob?: () => Promise<Blob | null>;
  }

  interface ShadowTake {
    id: number;
    url: string;
    durationSec: number;
    peaks: number[];
    transcript: string;
    diff: DictationResult | null;
    pace: PaceMetrics | null;
    prosody: ProsodyComparison | null;
    soloPitch: SoloPitchSummary | null;
  }

  interface SpeechRecognitionResultItem {
    transcript: string;
  }

  interface SpeechRecognitionResultListLike {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length: number;
      [index: number]: SpeechRecognitionResultItem;
    };
  }

  interface SpeechRecognitionEventLike {
    resultIndex: number;
    results: SpeechRecognitionResultListLike;
  }

  interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }

  type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

  let {
    onPlaySample,
    onPauseSample,
    sampleDurationMs,
    sampleText = "",
    onSpeedChange,
    getSampleAudioBlob,
  }: Props = $props();

  const SPEED_OPTIONS = [0.75, 1, 1.25] as const;
  const GAP_OPTIONS = [0, 500, 1000, 1500] as const;
  const MAX_TAKES = 5;

  const speechRecognitionCtor = $derived.by<SpeechRecognitionCtor | null>(() => {
    if (typeof window === "undefined") return null;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
  });

  let recording = $state(false);
  let recordSec = $state(0);
  let takes = $state<ShadowTake[]>([]);
  let selectedTakeId = $state<number | null>(null);
  let playbackPosSec = $state(0);
  let playingYours = $state(false);
  let playbackSpeed = $state<0.75 | 1 | 1.25>(1);
  let loopCompare = $state(false);
  let blindMode = $state(false);
  let sttEnabled = $state(true);
  let pauseGapMs = $state<0 | 500 | 1000 | 1500>(500);
  let autoStopVad = $state(true);
  let autoCompareAfterGuided = $state(true);
  let vadStatus = $state<"waiting" | "speaking" | "finishing">("waiting");
  let vadSilencePct = $state(0);
  let guidedPhase = $state<"idle" | "listening" | "pause" | "recording">("idle");
  let guidedProgressPct = $state(0);
  let comparePhase = $state<"idle" | "playingA" | "playingB">("idle");
  let liveTranscript = $state("");
  let micLevels = $state<number[]>(Array.from({ length: 24 }, () => 0.2));
  let micError = $state("");
  let usingNativeMic = $state(false);

  let nextTakeId = 1;
  let mediaRecorder: MediaRecorder | null = null;
  let micStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let recognition: SpeechRecognitionLike | null = null;
  let finalTranscriptBuf = "";
  let interimTranscriptBuf = "";
  let rafId: number | null = null;
  let chunks: Blob[] = [];
  let compareTimer: ReturnType<typeof setTimeout> | null = null;
  let guidedTimer: ReturnType<typeof setTimeout> | null = null;
  let guidedAutoStopTimer: ReturnType<typeof setTimeout> | null = null;
  let guidedProgressTimer: ReturnType<typeof setInterval> | null = null;
  let recordTimer: ReturnType<typeof setInterval> | null = null;
  let activePlayback: HTMLAudioElement | null = null;
  let pendingAutoCompare = false;
  let analyzingProsody = $state(false);
  let cachedSamplePcm: { key: string; pcm: Float32Array; sampleRate: number } | null = null;
  let destroyed = false;

  const PITCH_SVG_W = 320;
  const PITCH_SVG_H = 68;

  function buildPitchSvgPath(
    curve: Array<number | null>,
    w = PITCH_SVG_W,
    h = PITCH_SVG_H,
  ): string {
    if (curve.length < 2) return "";
    const minSt = -8;
    const maxSt = 8;
    const padY = 6;
    const usableH = h - padY * 2;
    let d = "";
    let penDown = false;
    for (let i = 0; i < curve.length; i++) {
      const val = curve[i];
      if (val === null) {
        penDown = false;
        continue;
      }
      const clamped = Math.max(minSt, Math.min(maxSt, val));
      const x = (i / (curve.length - 1)) * w;
      const y = padY + (1 - (clamped - minSt) / (maxSt - minSt)) * usableH;
      d += penDown ? ` L${x.toFixed(1)},${y.toFixed(1)}` : `M${x.toFixed(1)},${y.toFixed(1)}`;
      penDown = true;
    }
    return d;
  }

  function scoreColorClass(score: number): string {
    if (score >= 80) return "text-teal";
    if (score >= 60) return "text-amber";
    return "text-coral";
  }

  function scoreBgClass(score: number): string {
    if (score >= 80) return "bg-teal";
    if (score >= 60) return "bg-amber";
    return "bg-coral";
  }

  async function runProsodyAnalysisForTake(takeId: number, userBlob: Blob) {
    analyzingProsody = true;
    try {
      const userPcm = await decodeBlobToPcm(userBlob);
      if (destroyed || !userPcm) return;

      let prosody: ProsodyComparison | null = null;
      let soloPitch: SoloPitchSummary | null = null;

      if (getSampleAudioBlob) {
        const cacheKey = sampleText.trim();
        let samplePcm = cachedSamplePcm?.key === cacheKey ? cachedSamplePcm : null;
        if (!samplePcm) {
          const sampleBlob = await getSampleAudioBlob().catch(() => null);
          if (sampleBlob) {
            const decoded = await decodeBlobToPcm(sampleBlob);
            if (decoded) {
              samplePcm = { key: cacheKey, ...decoded };
              cachedSamplePcm = samplePcm;
            }
          }
        }
        if (samplePcm && !destroyed) {
          prosody = compareProsody(
            samplePcm.pcm,
            samplePcm.sampleRate,
            userPcm.pcm,
            userPcm.sampleRate,
          );
        }
      }

      if (!prosody && !destroyed) {
        soloPitch = analyzeSoloPitch(userPcm.pcm, userPcm.sampleRate);
      }

      if (!destroyed && (prosody || soloPitch)) {
        takes = takes.map((item) => (item.id === takeId ? { ...item, prosody, soloPitch } : item));
      }
    } finally {
      if (!destroyed) analyzingProsody = false;
    }
  }

  const effectiveSampleMs = $derived(
    sampleDurationMs && sampleDurationMs > 0
      ? Math.round(sampleDurationMs / playbackSpeed)
      : estimateSpeechDurationMs(sampleText, playbackSpeed),
  );

  const activeTake = $derived(takes.find((item) => item.id === selectedTakeId) ?? takes[0] ?? null);

  const playbackProgressRatio = $derived(
    activeTake && activeTake.durationSec > 0
      ? Math.min(1, Math.max(0, playbackPosSec / activeTake.durationSec))
      : 0,
  );

  function formatSec(sec: number): string {
    const clean = Math.max(0, Math.floor(sec));
    const m = Math.floor(clean / 60);
    const s = clean % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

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
    if (guidedAutoStopTimer) {
      clearTimeout(guidedAutoStopTimer);
      guidedAutoStopTimer = null;
    }
    if (guidedProgressTimer) {
      clearInterval(guidedProgressTimer);
      guidedProgressTimer = null;
    }
    comparePhase = "idle";
    guidedPhase = "idle";
    guidedProgressPct = 0;
  }

  function stopRecognition() {
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
      } catch {
        // ignore stop errors
      }
      recognition = null;
    }
  }

  function startRecognition() {
    finalTranscriptBuf = "";
    interimTranscriptBuf = "";
    liveTranscript = "";
    if (!sttEnabled || !speechRecognitionCtor) return;
    try {
      const rec = new speechRecognitionCtor();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let nextFinal = "";
        let nextInterim = "";
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript ?? "";
          if (item?.isFinal) {
            nextFinal += `${text} `;
          } else {
            nextInterim += `${text} `;
          }
        }
        finalTranscriptBuf = nextFinal.trim();
        interimTranscriptBuf = nextInterim.trim();
        liveTranscript = `${finalTranscriptBuf} ${interimTranscriptBuf}`.trim();
      };
      rec.onerror = () => {
        // Gracefully ignore STT errors so audio recording continues uninterrupted
      };
      rec.start();
      recognition = rec;
    } catch {
      recognition = null;
    }
  }

  function stopRecordTimers() {
    if (recordTimer) {
      clearInterval(recordTimer);
      recordTimer = null;
    }
    if (guidedAutoStopTimer) {
      clearTimeout(guidedAutoStopTimer);
      guidedAutoStopTimer = null;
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
      micLevels = micLevels.map((_, i) => 0.2 + (Math.sin(Date.now() / 110 + i * 0.65) + 1) * 0.35);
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
      analyser.fftSize = 64;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      const vadState = createVadState(Date.now());
      vadStatus = "waiting";
      vadSilencePct = 0;
      const tick = () => {
        if (!recording || destroyed) return;
        analyser.getByteFrequencyData(data);
        micLevels = Array.from({ length: 24 }, (_, idx) => {
          const val = data[idx % data.length] ?? 0;
          return Math.max(0.14, Math.min(1, val / 170));
        });
        if (autoStopVad) {
          analyser.getByteTimeDomainData(timeData);
          const rms = computeTimeDomainRms(timeData);
          const vadRes = stepVadState(vadState, rms, Date.now());
          vadStatus = !vadRes.speechDetected
            ? "waiting"
            : vadRes.silenceProgress > 0.25
              ? "finishing"
              : "speaking";
          vadSilencePct = Math.round(vadRes.silenceProgress * 100);
          if (vadRes.shouldStop) {
            if (vadRes.reason === "no_speech") {
              pendingAutoCompare = false;
            } else {
              pendingAutoCompare = autoCompareAfterGuided;
            }
            void stopRecording();
            return;
          }
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      startSyntheticMeter();
    }
  }

  async function saveRecordedBlob(blob: Blob, fallbackDurationSec: number) {
    if (destroyed || blob.size === 0) return;
    const url = URL.createObjectURL(blob);
    const { peaks, durationSec } = await extractWaveformPeaks(blob, 48);
    if (destroyed) {
      URL.revokeObjectURL(url);
      return;
    }
    const finalDuration = durationSec > 0.2 ? durationSec : Math.max(1, fallbackDurationSec);
    const spoken = (finalTranscriptBuf || interimTranscriptBuf || liveTranscript).trim();
    const diff =
      sampleText.trim().length > 0 && spoken.length > 0
        ? computeDictationDiff(sampleText, spoken)
        : null;
    const pace = computePaceMetrics(sampleText, effectiveSampleMs, finalDuration);

    const newTake: ShadowTake = {
      id: nextTakeId++,
      url,
      durationSec: finalDuration,
      peaks,
      transcript: spoken,
      diff,
      pace,
      prosody: null,
      soloPitch: null,
    };

    const nextList = [newTake, ...takes];
    const kept = nextList.slice(0, MAX_TAKES);
    for (const dropped of nextList.slice(MAX_TAKES)) {
      URL.revokeObjectURL(dropped.url);
    }
    takes = kept;
    selectedTakeId = newTake.id;

    void runProsodyAnalysisForTake(newTake.id, blob);

    if (pendingAutoCompare) {
      pendingAutoCompare = false;
      runCompareCycle();
    }
  }

  async function stopRecording() {
    if (!recording) return;
    stopRecordTimers();
    stopRecognition();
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
          await saveRecordedBlob(blob, recordSec);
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
  }

  async function toggleRecord(isGuided = false) {
    if (recording) {
      pendingAutoCompare = false;
      await stopRecording();
      return;
    }

    if (!isGuided) {
      clearCompareTimers();
      pendingAutoCompare = autoStopVad && autoCompareAfterGuided;
    }
    stopPlayback();
    micError = "";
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
        void saveRecordedBlob(blob, recordSec);
      };

      mediaRecorder.start();
      usingNativeMic = false;
      recording = true;
      startLiveAnalyser(stream);
      startRecognition();
      recordTimer = setInterval(() => {
        recordSec += 1;
      }, 1000);
    } catch {
      try {
        await invokeCmd<void>("start_mic_recording");
        usingNativeMic = true;
        recording = true;
        startSyntheticMeter();
        startRecognition();
        recordTimer = setInterval(() => {
          recordSec += 1;
        }, 1000);
      } catch (err) {
        pendingAutoCompare = false;
        guidedPhase = "idle";
        micError = err instanceof Error ? err.message : t("study.micError");
        stopMicStreamOnly();
      }
    }
  }

  function playRecorded(onFinished?: () => void, startAtRatio?: number) {
    const take = activeTake;
    if (!take) return;
    if (playingYours && !onFinished && startAtRatio === undefined) {
      stopPlayback();
      return;
    }
    onPauseSample?.();
    stopPlayback();
    const audio = new Audio(take.url);
    audio.playbackRate = playbackSpeed;
    if (startAtRatio !== undefined && take.durationSec > 0) {
      const targetSec = Math.max(
        0,
        Math.min(take.durationSec - 0.05, startAtRatio * take.durationSec),
      );
      audio.currentTime = targetSec;
      playbackPosSec = targetSec;
    }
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

  function handleWaveformClick(e: MouseEvent) {
    const take = activeTake;
    if (!take) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (activePlayback && playingYours) {
      activePlayback.currentTime = ratio * take.durationSec;
      playbackPosSec = activePlayback.currentTime;
    } else {
      playRecorded(undefined, ratio);
    }
  }

  function setSpeed(spd: 0.75 | 1 | 1.25) {
    playbackSpeed = spd;
    onSpeedChange?.(spd);
    if (activePlayback) {
      activePlayback.playbackRate = spd;
    }
  }

  function cyclePauseGap() {
    const idx = GAP_OPTIONS.indexOf(pauseGapMs);
    pauseGapMs = GAP_OPTIONS[(idx + 1) % GAP_OPTIONS.length] ?? 500;
  }

  function runCompareCycle() {
    if (!activeTake || destroyed) return;
    clearCompareTimers();
    comparePhase = "playingA";
    onPlaySample();
    const waitMs = Math.max(850, Math.min(18000, effectiveSampleMs));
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
    if (guidedPhase !== "idle") {
      pendingAutoCompare = false;
      clearCompareTimers();
      onPauseSample?.();
      return;
    }
    if (recording) return;
    clearCompareTimers();
    stopPlayback();
    guidedPhase = "listening";
    guidedProgressPct = 0;
    onPlaySample();

    const listenMs = Math.max(850, Math.min(18000, effectiveSampleMs));
    const startedAt = Date.now();
    guidedProgressTimer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      guidedProgressPct = Math.min(100, Math.round((elapsed / listenMs) * 100));
    }, 60);

    const beginSpeakPhase = () => {
      if (destroyed) return;
      guidedPhase = "recording";
      pendingAutoCompare = autoCompareAfterGuided;
      void toggleRecord(true);
      const maxRecordMs = autoStopVad
        ? Math.max(15000, Math.round(listenMs * 2.5))
        : Math.max(2400, Math.round(listenMs * 1.35) + 900);
      guidedAutoStopTimer = setTimeout(() => {
        guidedAutoStopTimer = null;
        if (recording && !destroyed) {
          void stopRecording();
        }
      }, maxRecordMs);
    };

    guidedTimer = setTimeout(() => {
      guidedTimer = null;
      if (guidedProgressTimer) {
        clearInterval(guidedProgressTimer);
        guidedProgressTimer = null;
      }
      guidedProgressPct = 100;
      if (destroyed) return;
      onPauseSample?.();

      if (pauseGapMs > 0) {
        guidedPhase = "pause";
        guidedTimer = setTimeout(() => {
          guidedTimer = null;
          beginSpeakPhase();
        }, pauseGapMs);
      } else {
        beginSpeakPhase();
      }
    }, listenMs);
  }

  function deleteTake(id: number) {
    const target = takes.find((item) => item.id === id);
    if (!target) return;
    if (activeTake?.id === id) {
      loopCompare = false;
      clearCompareTimers();
      stopPlayback();
    }
    URL.revokeObjectURL(target.url);
    takes = takes.filter((item) => item.id !== id);
    if (selectedTakeId === id) {
      selectedTakeId = takes[0]?.id ?? null;
    }
  }

  onDestroy(() => {
    destroyed = true;
    clearCompareTimers();
    stopRecordTimers();
    stopRecognition();
    if (usingNativeMic) {
      usingNativeMic = false;
      void invokeCmd("stop_mic_recording").catch(() => {});
    } else if (mediaRecorder && recording) {
      mediaRecorder.stop();
    }
    stopMicStreamOnly();
    stopPlayback();
    for (const item of takes) {
      URL.revokeObjectURL(item.url);
    }
    takes = [];
  });
</script>

<div class="space-y-2.5 rounded-2xl border border-line bg-surface p-3 shadow-card sm:px-4 sm:py-3">
  <!-- Header + Primary Action Bar -->
  <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs font-bold text-ink">{t("study.shadowingTitle")}</span>

      {#if guidedPhase === "listening"}
        <span
          class="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary"
        >
          1/3 · {t("study.shadowingListening")}
        </span>
      {:else if guidedPhase === "pause"}
        <span class="rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-semibold text-amber">
          2/3 · {t("study.shadowingPausePhase")}
        </span>
      {:else if guidedPhase === "recording" || recording}
        <span class="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-semibold text-coral">
          {guidedPhase === "recording" ? "3/3 · " : ""}{t("study.shadowingSpeakNow")}
        </span>
      {:else if comparePhase === "playingA"}
        <span
          class="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary"
        >
          {t("study.shadowingPlayingA")}
        </span>
      {:else if comparePhase === "playingB"}
        <span class="rounded-full bg-teal-soft px-2 py-0.5 text-[10px] font-semibold text-teal">
          {t("study.shadowingPlayingB")}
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
        <Volume2 class="h-3.5 w-3.5 shrink-0" />
        <span class="truncate">{t("study.shadowingSample")}</span>
      </button>

      <button
        type="button"
        onclick={startGuidedShadow}
        disabled={recording && guidedPhase === "idle"}
        class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition disabled:opacity-40 sm:px-2.5 sm:text-xs {guidedPhase !==
        'idle'
          ? 'border-violet bg-violet text-white'
          : 'border-violet/30 bg-violet-soft text-violet hover:opacity-90'}"
      >
        {#if guidedPhase !== "idle"}
          <Square class="h-3 w-3 shrink-0 fill-current" />
          <span class="truncate">{t("study.shadowingStop")}</span>
        {:else}
          <Sparkles class="h-3.5 w-3.5 shrink-0" />
          <span class="truncate">{t("study.shadowingAuto")}</span>
        {/if}
      </button>

      <button
        type="button"
        onclick={() => void toggleRecord(false)}
        class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs {recording
          ? 'bg-coral text-white'
          : 'border border-line bg-subtle text-ink hover:border-primary/40'}"
      >
        {#if recording}
          <Square class="h-3 w-3 shrink-0 fill-current" />
          <span class="truncate">{t("study.shadowingStop")}</span>
          <span class="font-mono text-[10px] opacity-90">{formatSec(recordSec)}</span>
        {:else}
          <Mic class="h-3.5 w-3.5 shrink-0" />
          <span class="truncate">{t("study.shadowingRecord")}</span>
        {/if}
      </button>
    </div>
  </div>

  <!-- Guided Listening Progress Bar -->
  {#if guidedPhase === "listening"}
    <div class="h-1 w-full overflow-hidden rounded-full bg-primary-soft">
      <div
        class="h-full rounded-full bg-primary transition-all duration-75"
        style={`width: ${guidedProgressPct}%`}
      ></div>
    </div>
  {/if}

  <!-- Drill Options Strip -->
  <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
    <div class="flex flex-wrap items-center gap-1.5">
      <div class="flex rounded-lg border border-line bg-subtle p-0.5 text-[10px]">
        {#each SPEED_OPTIONS as spd (spd)}
          <button
            type="button"
            onclick={() => setSpeed(spd)}
            class="rounded px-1.5 py-0.5 font-mono font-semibold transition {playbackSpeed === spd
              ? 'bg-surface text-primary shadow-xs'
              : 'text-muted hover:text-ink'}"
          >
            {spd}x
          </button>
        {/each}
      </div>

      <button
        type="button"
        onclick={cyclePauseGap}
        class="rounded-lg border border-line bg-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-primary/40 hover:text-ink"
      >
        {t("study.shadowingPauseGap", { sec: (pauseGapMs / 1000).toFixed(1) })}
      </button>

      <button
        type="button"
        onclick={() => (autoStopVad = !autoStopVad)}
        class="rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition {autoStopVad
          ? 'border-coral/40 bg-coral-soft text-coral'
          : 'border-line bg-subtle text-muted hover:text-ink'}"
      >
        {t("study.shadowingAutoStop")}
      </button>

      <button
        type="button"
        onclick={() => (autoCompareAfterGuided = !autoCompareAfterGuided)}
        class="rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition {autoCompareAfterGuided
          ? 'border-violet/40 bg-violet-soft text-violet'
          : 'border-line bg-subtle text-muted hover:text-ink'}"
      >
        {t("study.shadowingAutoCompare")}
      </button>
    </div>

    <div class="flex items-center gap-1.5">
      {#if speechRecognitionCtor}
        <button
          type="button"
          onclick={() => (sttEnabled = !sttEnabled)}
          class="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition {sttEnabled
            ? 'border-teal/40 bg-teal-soft text-teal'
            : 'border-line bg-subtle text-muted hover:text-ink'}"
        >
          <CheckCircle2 class="h-3 w-3" />
          {t("study.shadowingSttLabel")}
        </button>
      {/if}

      {#if sampleText}
        <button
          type="button"
          onclick={() => (blindMode = !blindMode)}
          class="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition {blindMode
            ? 'border-amber/40 bg-amber-soft text-amber'
            : 'border-line bg-subtle text-muted hover:text-ink'}"
        >
          {#if blindMode}
            <EyeOff class="h-3 w-3" />
            {t("study.shadowingBlindOff")}
          {:else}
            <Eye class="h-3 w-3" />
            {t("study.shadowingBlindOn")}
          {/if}
        </button>
      {/if}
    </div>
  </div>

  <!-- Sample Text (supports Blind Mode) -->
  {#if sampleText}
    {#if blindMode}
      <button
        type="button"
        onclick={() => (blindMode = false)}
        class="w-full rounded-xl border border-dashed border-amber/40 bg-amber-soft/40 px-3 py-2 text-left text-xs text-amber transition hover:bg-amber-soft/70"
      >
        {t("study.shadowingBlindHint")}
      </button>
    {:else}
      <p
        class="rounded-xl border border-line-subtle bg-subtle/60 px-3 py-2 text-xs leading-relaxed text-ink italic"
      >
        "{sampleText}"
      </p>
    {/if}
  {/if}

  <!-- Live Recording Waveform + Live STT -->
  {#if recording}
    <div class="space-y-1.5 rounded-xl border border-coral/30 bg-coral-soft/50 px-3 py-2">
      <div class="flex h-8 items-center justify-center gap-1">
        {#each micLevels as lvl, i (i)}
          <span
            class="w-1 rounded-full bg-coral transition-all duration-75"
            style={`height: ${Math.round(lvl * 26)}px`}
          ></span>
        {/each}
      </div>
      {#if autoStopVad && !usingNativeMic}
        <div class="flex items-center justify-center gap-2 text-[10px] font-semibold">
          <span
            class={vadStatus === "speaking"
              ? "text-teal"
              : vadStatus === "finishing"
                ? "text-amber"
                : "text-muted"}
          >
            {vadStatus === "speaking"
              ? t("study.shadowingVoiceDetected")
              : vadStatus === "finishing"
                ? t("study.shadowingSilenceStopping")
                : t("study.shadowingWaitingVoice")}
          </span>
          {#if vadStatus === "finishing"}
            <div class="h-1 w-16 overflow-hidden rounded-full bg-surface">
              <div
                class="h-full rounded-full bg-amber transition-all duration-75"
                style={`width: ${vadSilencePct}%`}
              ></div>
            </div>
          {/if}
        </div>
      {/if}
      {#if sttEnabled && speechRecognitionCtor}
        <p class="truncate text-center text-[11px] text-ink/80">
          {liveTranscript || t("study.shadowingListeningSpeech")}
        </p>
      {/if}
    </div>
  {:else if activeTake}
    <!-- Multi-Take Selector -->
    {#if takes.length > 1}
      <div class="flex flex-wrap items-center gap-1">
        {#each takes as item, idx (item.id)}
          <button
            type="button"
            onclick={() => {
              stopPlayback();
              selectedTakeId = item.id;
            }}
            class="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition {activeTake.id ===
            item.id
              ? 'border-teal/40 bg-teal-soft text-teal'
              : 'border-line bg-subtle text-muted hover:text-ink'}"
          >
            <span>{t("study.shadowingTakeLabel", { num: takes.length - idx })}</span>
            {#if item.diff}
              <span class="font-mono opacity-80">{item.diff.accuracy}%</span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}

    <!-- Interactive Waveform Player + Compare Controls -->
    <div class="space-y-2 rounded-xl border border-line-subtle bg-subtle/60 p-2.5 sm:px-3">
      <div class="flex items-center gap-2">
        <button
          type="button"
          onclick={() => playRecorded()}
          class="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition {playingYours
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

        <!-- Click-to-seek 48-bar Waveform -->
        <button
          type="button"
          onclick={handleWaveformClick}
          aria-label={t("study.shadowingYours")}
          class="flex h-8 min-w-20 flex-1 cursor-pointer items-center gap-[2px] rounded-lg px-1 transition hover:bg-surface/60"
        >
          {#each activeTake.peaks as peak, idx (idx)}
            {@const barRatio = (idx + 0.5) / activeTake.peaks.length}
            {@const played = barRatio <= playbackProgressRatio}
            <span
              class="flex-1 rounded-full transition-colors duration-100 {played
                ? 'bg-teal'
                : 'bg-line'}"
              style={`height: ${Math.max(4, Math.round(peak * 24))}px`}
            ></span>
          {/each}
        </button>

        <span class="shrink-0 font-mono text-[10px] text-muted">
          {formatSec(playbackPosSec)}/{formatSec(activeTake.durationSec)}
        </span>
      </div>

      <!-- Pace / WPM + Compare A->B + Loop + Delete -->
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
          {#if activeTake.pace}
            <span
              class="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold {activeTake
                .pace.rating === 'good'
                ? 'border-teal/30 bg-teal-soft text-teal'
                : 'border-amber/30 bg-amber-soft text-amber'}"
            >
              <Gauge class="h-3 w-3" />
              {#if activeTake.pace.rating === "good"}
                {t("study.shadowingPaceGood")}
              {:else if activeTake.pace.rating === "fast"}
                {t("study.shadowingPaceFast", { pct: activeTake.pace.diffPct })}
              {:else}
                {t("study.shadowingPaceSlow", { pct: activeTake.pace.diffPct })}
              {/if}
              {#if activeTake.pace.wpm > 0}
                · {t("study.shadowingWpm", { wpm: activeTake.pace.wpm })}
              {/if}
            </span>
          {/if}
        </div>

        <div class="flex items-center gap-1.5">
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
            onclick={() => deleteTake(activeTake.id)}
            title={t("common.delete")}
            class="rounded-lg p-1 text-muted hover:bg-coral-soft hover:text-coral"
          >
            <Trash2 class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <!-- Prosody & Acoustic Analysis (DTW · YIN Pitch · MFCC Timbre) -->
      {#if analyzingProsody && !activeTake.prosody && !activeTake.soloPitch}
        <p class="border-t border-line-subtle pt-2 text-[11px] text-muted">
          {t("study.prosodyAnalyzing")}
        </p>
      {:else if activeTake.prosody}
        {@const pr = activeTake.prosody}
        {@const samplePath = buildPitchSvgPath(pr.samplePitchCurve)}
        {@const userPath = buildPitchSvgPath(pr.userPitchCurve)}
        <div class="space-y-2 border-t border-line-subtle pt-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span class="font-semibold text-ink">{t("study.prosodyTitle")}</span>
            <span
              class="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold {pr.overallScore >= 80
                ? 'bg-teal-soft text-teal'
                : pr.overallScore >= 60
                  ? 'bg-amber-soft text-amber'
                  : 'bg-coral-soft text-coral'}"
            >
              {t("study.prosodyOverall", { score: pr.overallScore })}
            </span>
          </div>

          <!-- 3-Axis Scores -->
          <div class="grid grid-cols-3 gap-2 text-[10px]">
            {#each [{ label: t("study.prosodyPitch"), val: pr.pitchScore }, { label: t("study.prosodyTiming"), val: pr.timingScore }, { label: t("study.prosodyTimbre"), val: pr.timbreScore }] as metric (metric.label)}
              <div class="space-y-1 rounded-lg border border-line-subtle bg-surface px-2 py-1.5">
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-muted">{metric.label}</span>
                  <span class="font-mono font-bold {scoreColorClass(metric.val)}">
                    {metric.val}%
                  </span>
                </div>
                <div class="h-1 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    class="h-full rounded-full transition-all duration-300 {scoreBgClass(
                      metric.val,
                    )}"
                    style={`width: ${metric.val}%`}
                  ></div>
                </div>
              </div>
            {/each}
          </div>

          <!-- Dual-Line Pitch Contour Overlay (Semitone-normalized) -->
          {#if samplePath || userPath}
            <div class="space-y-1 rounded-lg border border-line-subtle bg-surface p-2">
              <div class="flex items-center justify-end gap-3 text-[10px] text-muted">
                <span class="inline-flex items-center gap-1">
                  <span class="h-1.5 w-3 rounded-full bg-primary"></span>
                  {t("study.prosodySampleLegend")}
                  {#if pr.sampleMedianHz}
                    <span class="font-mono opacity-75">({pr.sampleMedianHz}Hz)</span>
                  {/if}
                </span>
                <span class="inline-flex items-center gap-1">
                  <span class="h-1.5 w-3 rounded-full bg-teal"></span>
                  {t("study.prosodyYoursLegend")}
                  {#if pr.userMedianHz}
                    <span class="font-mono opacity-75">({pr.userMedianHz}Hz)</span>
                  {/if}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${PITCH_SVG_W} ${PITCH_SVG_H}`}
                class="h-16 w-full overflow-visible"
                aria-label={t("study.prosodyPitch")}
              >
                <!-- Baseline (0 semitone = speaker median F0) -->
                <line
                  x1="0"
                  y1={PITCH_SVG_H / 2}
                  x2={PITCH_SVG_W}
                  y2={PITCH_SVG_H / 2}
                  stroke="currentColor"
                  stroke-dasharray="3 3"
                  class="text-line"
                  stroke-width="1"
                />
                <!-- Highlighted mismatch regions -->
                {#each pr.mismatchRegions as reg, rIdx (rIdx)}
                  <rect
                    x={reg.startRatio * PITCH_SVG_W}
                    y="0"
                    width={(reg.endRatio - reg.startRatio) * PITCH_SVG_W}
                    height={PITCH_SVG_H}
                    rx="4"
                    class={reg.kind === "pitch" ? "fill-amber/15" : "fill-coral/15"}
                  />
                {/each}
                {#if samplePath}
                  <path
                    d={samplePath}
                    fill="none"
                    stroke="currentColor"
                    class="text-primary"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                {/if}
                {#if userPath}
                  <path
                    d={userPath}
                    fill="none"
                    stroke="currentColor"
                    class="text-teal"
                    stroke-width="2"
                    stroke-dasharray="4 2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                {/if}
              </svg>
            </div>
          {/if}

          <!-- Actionable Coaching Tips -->
          {#if pr.tips.length > 0}
            <ul class="space-y-1 text-[11px] leading-snug text-ink/90">
              {#each pr.tips as tip, tipIdx (tipIdx)}
                <li class="flex items-start gap-1.5">
                  <span
                    class="mt-0.5 text-[10px] {tip.code === 'great_match'
                      ? 'text-teal'
                      : 'text-amber'}"
                  >
                    ●
                  </span>
                  <span>
                    {#if tip.code === "great_match"}
                      {t("study.prosodyTip.great_match")}
                    {:else if tip.code === "end_rising_missing"}
                      {t("study.prosodyTip.end_rising_missing")}
                    {:else if tip.code === "end_falling_missing"}
                      {t("study.prosodyTip.end_falling_missing")}
                    {:else if tip.code === "pitch_too_flat"}
                      {t("study.prosodyTip.pitch_too_flat")}
                    {:else if tip.code === "pace_too_fast"}
                      {t("study.prosodyTip.pace_too_fast")}
                    {:else if tip.code === "pace_too_slow"}
                      {t("study.prosodyTip.pace_too_slow")}
                    {:else if tip.code === "timing_uneven"}
                      {t("study.prosodyTip.timing_uneven")}
                    {:else}
                      {t("study.prosodyTip.timbre_segment_off", { pct: tip.positionPct ?? 50 })}
                    {/if}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else if activeTake.soloPitch}
        {@const sp = activeTake.soloPitch}
        {@const soloPath = buildPitchSvgPath(sp.pitchCurve)}
        <div class="space-y-1.5 border-t border-line-subtle pt-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span class="font-semibold text-ink">{t("study.prosodySoloTitle")}</span>
            <span class="text-muted">
              {t("study.prosodySoloHint", {
                range: sp.rangeSemitones,
                dir:
                  sp.endingDirection === "rising"
                    ? t("study.prosodyDirRising")
                    : sp.endingDirection === "falling"
                      ? t("study.prosodyDirFalling")
                      : t("study.prosodyDirFlat"),
              })}
            </span>
          </div>
          {#if soloPath}
            <div class="rounded-lg border border-line-subtle bg-surface px-2 py-1">
              <svg
                viewBox={`0 0 ${PITCH_SVG_W} ${PITCH_SVG_H}`}
                class="h-12 w-full overflow-visible"
                aria-label={t("study.prosodySoloTitle")}
              >
                <line
                  x1="0"
                  y1={PITCH_SVG_H / 2}
                  x2={PITCH_SVG_W}
                  y2={PITCH_SVG_H / 2}
                  stroke="currentColor"
                  stroke-dasharray="3 3"
                  class="text-line"
                  stroke-width="1"
                />
                <path
                  d={soloPath}
                  fill="none"
                  stroke="currentColor"
                  class="text-teal"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
          {/if}
        </div>
      {/if}

      <!-- Speech-to-Text Pronunciation Diff -->
      {#if activeTake.diff}
        <div class="space-y-1.5 border-t border-line-subtle pt-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-muted">{t("study.shadowingSpoken")}</span>
            <span
              class="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold {activeTake.diff
                .accuracy >= 85
                ? 'bg-teal-soft text-teal'
                : activeTake.diff.accuracy >= 60
                  ? 'bg-amber-soft text-amber'
                  : 'bg-coral-soft text-coral'}"
            >
              {t("study.accuracy", { pct: activeTake.diff.accuracy })}
            </span>
          </div>
          <div class="flex flex-wrap gap-1 text-xs">
            {#each activeTake.diff.tokens as tok, idx (idx)}
              {#if tok.status === "correct"}
                <span class="rounded-md bg-teal-soft px-1.5 py-0.5 font-medium text-teal">
                  {tok.text}
                </span>
              {:else if tok.status === "wrong"}
                <span class="rounded-md bg-coral-soft px-1.5 py-0.5 text-coral">
                  <s class="opacity-70">{tok.text}</s> → <strong>{tok.expected}</strong>
                </span>
              {:else if tok.status === "missing"}
                <span class="rounded-md bg-amber-soft px-1.5 py-0.5 text-amber">+{tok.text}</span>
              {:else}
                <span class="rounded-md bg-surface px-1.5 py-0.5 text-muted line-through">
                  {tok.text}
                </span>
              {/if}
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {:else}
    <p class="text-[11px] text-muted">{t("study.shadowingNoTake")}</p>
  {/if}

  {#if micError}
    <p class="text-xs text-coral">{micError}</p>
  {/if}
</div>
