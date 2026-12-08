<script lang="ts">
  import { getVersion } from "@tauri-apps/api/app";
  import { save } from "@tauri-apps/plugin-dialog";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import {
    ArrowDown,
    ArrowUp,
    Check,
    Cloud,
    CloudDownload,
    CloudUpload,
    Download,
    ExternalLink,
    History,
    Info,
    LogIn,
    LogOut,
    Palette,
    RefreshCw,
    RotateCcw,
    Scale,
    ShieldAlert,
    Sparkles,
    Trash2,
    Upload,
    Volume2,
  } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { invokeCmd } from "$lib/shared/tauri";
  import { aiApi } from "$lib/features/ai-practice/api";
  import {
    appearance,
    GOOGLE_FONT_OPTIONS,
    IPA_FONT_OPTIONS,
    resetAppearance,
    THEME_OPTIONS,
  } from "$lib/features/appearance/appearance.svelte";
  import MascotAvatar from "$lib/features/mascot/MascotAvatar.svelte";
  import { DEFAULT_MASCOT_NAME } from "$lib/features/mascot/engine";
  import { MASCOT_SPECIES } from "$lib/features/mascot/registry";
  import { syncApi } from "$lib/features/sync/api";
  import {
    getPendingDriveConflict,
    setPendingDriveConflict,
  } from "$lib/features/sync/autoBackup.svelte";
  import { playAudioBytes, playWordAudio, speakSystemTts, ttsApi } from "$lib/shared/audio";
  import Select, { type SelectOption } from "$lib/shared/components/Select.svelte";
  import {
    i18nState,
    setLocale,
    SUPPORTED_LOCALES,
    t,
    type Locale,
    type TranslationKey,
  } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import type { AppUpdateInfo, GoogleDriveBackupInfo, LocalBackupEntry } from "$lib/shared/types";

  interface Props {
    onRestored: () => void;
  }

  let { onRestored }: Props = $props();

  type SettingsSection = "appearance" | "study" | "tts" | "ai" | "sync" | "about";
  let activeSection = $state<SettingsSection>("appearance");

  // --- TTS State ---
  interface ProviderMeta {
    id: string;
    label: string;
    desc: string;
    sampleText: string;
    voices: SelectOption[];
    defaultVoice: string;
  }

  const ALL_PROVIDERS: ProviderMeta[] = [
    {
      id: "google_tts",
      label: "Google Translate TTS",
      desc: "Stable support for single words, phrases, and full sentences.",
      sampleText: "Ubiquitous learners stay resilient.",
      voices: [
        { value: "en-US", label: "US English (en-US)" },
        { value: "en-GB", label: "UK English (en-GB)" },
        { value: "en-AU", label: "Australian (en-AU)" },
        { value: "en-IN", label: "Indian (en-IN)" },
      ],
      defaultVoice: "en-US",
    },
    {
      id: "youdao_tts",
      label: "Youdao Voice (US / UK)",
      desc: "Clear pronunciation for individual vocabulary and phrases.",
      sampleText: "give up",
      voices: [
        { value: "us", label: "US English" },
        { value: "uk", label: "UK English" },
      ],
      defaultVoice: "us",
    },
    {
      id: "system_tts",
      label: "System Voice (Offline OS)",
      desc: "Built-in OS speech synthesis (Web Speech API / spd-say / espeak-ng).",
      sampleText: "Hello, stay resilient.",
      voices: [],
      defaultVoice: "",
    },
  ];

  let orderedItems = $state<Array<{ id: string; enabled: boolean }>>([]);
  let providerVoices = $state<Record<string, string>>({
    google_tts: "en-US",
    youdao_tts: "us",
  });
  let ttsSaving = $state(false);
  let testingTtsId = $state<string | null>(null);

  // --- AI State ---
  type ProviderId = "gemini" | "openai" | "ollama" | "custom";
  const AI_PRESETS: Record<
    Exclude<ProviderId, "custom">,
    { label: string; baseUrl: string; defaultModel: string }
  > = {
    gemini: {
      label: "Google Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      defaultModel: "gemini-2.5-flash",
    },
    openai: {
      label: "OpenAI",
      baseUrl: "https://api.openai.com/v1",
      defaultModel: "gpt-4o-mini",
    },
    ollama: {
      label: "Ollama (Local)",
      baseUrl: "http://localhost:11434/v1",
      defaultModel: "llama3.2",
    },
  };

  let aiProvider = $state<ProviderId>("gemini");
  let aiBaseUrl = $state(AI_PRESETS.gemini.baseUrl);
  let aiApiKey = $state("");
  let aiModel = $state(AI_PRESETS.gemini.defaultModel);
  let savedAiKeys = $state<Record<ProviderId, string>>({
    gemini: "",
    openai: "",
    ollama: "",
    custom: "",
  });
  let availableModels = $state<string[]>([]);
  let aiTesting = $state(false);
  let aiSaving = $state(false);

  // --- Sync State ---
  let webdavUrl = $state("");
  let webdavUser = $state("");
  let webdavPass = $state("");
  let gdriveConnected = $state(false);
  let gdriveEmail = $state("");
  let gdriveClientId = $state("");
  let gdriveClientSecret = $state("");
  let showGdriveConfig = $state(false);
  let gdriveLoggingIn = $state(false);
  let gdriveBackupInfo = $state<GoogleDriveBackupInfo | null>(null);
  let gdriveAutoSync = $state(false);
  let driveConflictTime = $state<string | null>(null);
  let localBackups = $state<LocalBackupEntry[]>([]);
  let loadingBackupInfo = $state(false);
  let syncBusy = $state(false);
  let mediaStats = $state<{
    mediaDir: string;
    totalFiles: number;
    totalBytes: number;
    orphanFiles: number;
    orphanBytes: number;
  } | null>(null);
  let mediaBusy = $state(false);
  let confirmCleanMedia = $state(false);

  // --- About State ---
  const REPO_URL = "https://github.com/david-roark/v-learning";
  const LICENSE_URL = "https://github.com/david-roark/v-learning/blob/main/LICENSE";
  let appVersion = $state("0.3.0");
  let checkingUpdate = $state(false);
  let updateResult = $state<AppUpdateInfo | null>(null);

  async function handleManualUpdateCheck() {
    if (checkingUpdate) return;
    checkingUpdate = true;
    try {
      const info = await invokeCmd<AppUpdateInfo>("check_app_update");
      updateResult = info;
      if (info.hasUpdate) {
        toast.info(t("app.updateAvailable", { version: info.latestVersion }));
      } else {
        toast.success(t("app.upToDate", { version: info.currentVersion }));
      }
    } catch {
      toast.error(t("app.updateCheckFailed"));
    } finally {
      checkingUpdate = false;
    }
  }

  function detectAiProvider(url: string): ProviderId {
    const clean = url.trim().replace(/\/+$/, "");
    if (clean === AI_PRESETS.gemini.baseUrl) return "gemini";
    if (clean === AI_PRESETS.openai.baseUrl) return "openai";
    if (clean === AI_PRESETS.ollama.baseUrl) return "ollama";
    return "custom";
  }

  function selectAiProvider(next: ProviderId) {
    savedAiKeys[aiProvider] = aiApiKey;
    aiProvider = next;
    availableModels = [];
    if (next !== "custom") {
      aiBaseUrl = AI_PRESETS[next].baseUrl;
      aiModel = AI_PRESETS[next].defaultModel;
    }
    aiApiKey = savedAiKeys[next] ?? "";
  }

  async function loadTtsSettings() {
    const s = await ttsApi.getSettings();
    const nextVoices: Record<string, string> = {};
    for (const p of ALL_PROVIDERS) {
      if (p.voices.length > 0) {
        const saved = s.providerVoices?.[p.id] ?? (p.id === "google_tts" ? s.voice : "");
        nextVoices[p.id] = p.voices.some((v) => v.value === saved) ? saved : p.defaultVoice;
      }
    }
    providerVoices = nextVoices;
    const enabledSet = new Set(s.fallbackOrder);
    const list: Array<{ id: string; enabled: boolean }> = [];
    for (const id of s.fallbackOrder) {
      if (ALL_PROVIDERS.some((p) => p.id === id)) list.push({ id, enabled: true });
    }
    for (const p of ALL_PROVIDERS) {
      if (!enabledSet.has(p.id)) list.push({ id: p.id, enabled: false });
    }
    orderedItems = list;
  }

  function moveTtsItem(idx: number, delta: -1 | 1) {
    const next = idx + delta;
    if (next < 0 || next >= orderedItems.length) return;
    const copy = [...orderedItems];
    const [item] = copy.splice(idx, 1);
    copy.splice(next, 0, item);
    orderedItems = copy;
  }

  function toggleTtsItem(idx: number) {
    orderedItems = orderedItems.map((item, i) =>
      i === idx ? { ...item, enabled: !item.enabled } : item,
    );
  }

  async function saveTts(): Promise<boolean> {
    const fallbackOrder = orderedItems.filter((i) => i.enabled).map((i) => i.id);
    if (fallbackOrder.length === 0) {
      toast.error("Cần bật ít nhất 1 nguồn TTS.");
      return false;
    }
    ttsSaving = true;
    try {
      await ttsApi.saveSettings({
        fallbackOrder,
        voice: providerVoices.google_tts ?? "en-US",
        providerVoices,
      });
      return true;
    } catch (err) {
      toast.error(err);
      return false;
    } finally {
      ttsSaving = false;
    }
  }

  async function handleSaveTts(e: Event) {
    e.preventDefault();
    if (await saveTts()) toast.success("Saved TTS settings!");
  }

  async function handlePreviewTts(meta: ProviderMeta) {
    testingTtsId = meta.id;
    try {
      if (meta.id === "system_tts") {
        await speakSystemTts(meta.sampleText);
        return;
      }
      const voice = providerVoices[meta.id] ?? meta.defaultVoice;
      const bytes = await ttsApi.previewProvider(meta.id, voice, meta.sampleText);
      await playAudioBytes(bytes);
    } catch (err) {
      toast.error(err);
    } finally {
      testingTtsId = null;
    }
  }

  async function handleTestFallback() {
    if (!(await saveTts())) return;
    testingTtsId = "fallback";
    try {
      await playWordAudio("Ubiquitous learners stay resilient.");
    } finally {
      testingTtsId = null;
    }
  }

  async function loadAiSettings() {
    const s = await aiApi.getSettings();
    const detected = detectAiProvider(s.baseUrl);
    aiProvider = detected;
    aiBaseUrl = s.baseUrl;
    aiApiKey = s.apiKey;
    aiModel = s.model;
    savedAiKeys[detected] = s.apiKey;
  }

  async function handleTestAndFetchModels() {
    if (aiTesting) return;
    aiTesting = true;
    try {
      const models = await aiApi.listModels(aiBaseUrl, aiApiKey);
      availableModels = models;
      if (models.length > 0 && !models.includes(aiModel)) aiModel = models[0];
      toast.success(`Connected! Found ${models.length} models.`);
    } catch (err) {
      toast.error(err);
    } finally {
      aiTesting = false;
    }
  }

  async function handleSaveAi(e: Event) {
    e.preventDefault();
    aiSaving = true;
    try {
      await aiApi.saveSettings({ baseUrl: aiBaseUrl, apiKey: aiApiKey, model: aiModel });
      toast.success("Saved AI Tutor settings!");
    } catch (err) {
      toast.error(err);
    } finally {
      aiSaving = false;
    }
  }

  async function refreshGoogleBackupInfo() {
    loadingBackupInfo = true;
    try {
      gdriveBackupInfo = await syncApi.getGoogleDriveBackupInfo();
    } catch {
      gdriveBackupInfo = null;
    } finally {
      loadingBackupInfo = false;
    }
  }

  async function refreshLocalBackups() {
    try {
      localBackups = await syncApi.listLocalBackups();
    } catch {
      localBackups = [];
    }
  }

  async function loadMediaStats() {
    mediaBusy = true;
    try {
      mediaStats = await invokeCmd<{
        mediaDir: string;
        totalFiles: number;
        totalBytes: number;
        orphanFiles: number;
        orphanBytes: number;
      }>("get_media_storage_stats");
    } catch {
      mediaStats = null;
    } finally {
      mediaBusy = false;
    }
  }

  async function handleCleanupMedia() {
    confirmCleanMedia = false;
    mediaBusy = true;
    try {
      const rep = await invokeCmd<{ deletedFiles: number; freedBytes: number }>(
        "cleanup_orphan_media",
      );
      toast.success(
        t("settings.media.cleanedToast", {
          count: rep.deletedFiles,
          size: formatBytes(rep.freedBytes),
        }),
      );
      await loadMediaStats();
    } catch (err) {
      toast.error(err);
    } finally {
      mediaBusy = false;
    }
  }

  function formatBytes(bytes: number | null): string {
    if (bytes === null) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatBackupTime(iso: string | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
  }

  async function loadSyncSettings() {
    driveConflictTime = getPendingDriveConflict();
    void syncApi.getWebDavSettings().then((s) => {
      webdavUrl = s.url;
      webdavUser = s.username;
      webdavPass = s.password;
    });
    void syncApi.getGoogleDriveStatus().then((st) => {
      gdriveConnected = st.connected;
      gdriveEmail = st.userEmail;
      gdriveClientId = st.clientId;
      gdriveAutoSync = st.autoSync;
      showGdriveConfig = !st.clientId;
      if (st.connected) void refreshGoogleBackupInfo();
      else gdriveBackupInfo = null;
    });
    void refreshLocalBackups();
  }

  async function handleGoogleLogin() {
    syncBusy = true;
    gdriveLoggingIn = true;
    try {
      const { authUrl } = await syncApi.startGoogleDriveLogin(gdriveClientId, gdriveClientSecret);
      await openUrl(authUrl);
      const st = await syncApi.completeGoogleDriveLogin();
      gdriveConnected = st.connected;
      gdriveEmail = st.userEmail;
      gdriveClientId = st.clientId;
      gdriveAutoSync = st.autoSync;
      gdriveClientSecret = "";
      showGdriveConfig = false;
      toast.success(st.userEmail ? `Connected (${st.userEmail})` : "Connected to Google Drive");
      void refreshGoogleBackupInfo();
    } catch (e) {
      void syncApi.cancelGoogleDriveLogin();
      toast.error(e);
    } finally {
      gdriveLoggingIn = false;
      syncBusy = false;
    }
  }

  async function handleCancelGoogleLogin() {
    await syncApi.cancelGoogleDriveLogin();
    gdriveLoggingIn = false;
    syncBusy = false;
  }

  async function handleGoogleLogout() {
    syncBusy = true;
    try {
      const st = await syncApi.logoutGoogleDrive();
      gdriveConnected = st.connected;
      gdriveEmail = st.userEmail;
      gdriveAutoSync = st.autoSync;
      gdriveBackupInfo = null;
      driveConflictTime = null;
      toast.info("Signed out from Google Drive.");
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleToggleAutoSync() {
    try {
      const st = await syncApi.setGoogleDriveAutoSync(!gdriveAutoSync);
      gdriveAutoSync = st.autoSync;
    } catch (e) {
      toast.error(e);
    }
  }

  async function handleGooglePush(force = false) {
    syncBusy = true;
    try {
      const res = await syncApi.pushGoogleDrive(force);
      if (res.conflict) {
        driveConflictTime = res.remoteModifiedTime;
        setPendingDriveConflict(res.remoteModifiedTime);
        toast.warning("Remote Google Drive backup is newer.");
        return;
      }
      driveConflictTime = null;
      setPendingDriveConflict(null);
      toast.success("Backed up to Google Drive!");
      void refreshGoogleBackupInfo();
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleGooglePull() {
    syncBusy = true;
    try {
      const report = await syncApi.pullGoogleDrive();
      driveConflictTime = null;
      setPendingDriveConflict(null);
      toast.success(`Restored: ${report.decks} decks, ${report.notes} notes.`);
      void refreshGoogleBackupInfo();
      void refreshLocalBackups();
      onRestored();
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleGoogleMerge() {
    syncBusy = true;
    try {
      const report = await syncApi.mergeGoogleDrive();
      driveConflictTime = null;
      setPendingDriveConflict(null);
      toast.success(`Merged & pushed: ${report.decks} decks, ${report.notes} notes.`);
      void refreshGoogleBackupInfo();
      void refreshLocalBackups();
      onRestored();
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleCreateLocalBackup() {
    syncBusy = true;
    try {
      const created = await syncApi.createLocalBackup();
      if (created) toast.success("Created local snapshot!");
      else toast.info("No data to back up yet.");
      void refreshLocalBackups();
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleRestoreLocalBackup(filename: string) {
    syncBusy = true;
    try {
      const report = await syncApi.restoreLocalBackup(filename);
      toast.success(`Restored snapshot: ${report.decks} decks, ${report.notes} notes.`);
      void refreshLocalBackups();
      onRestored();
    } catch (e) {
      toast.error(e);
    } finally {
      syncBusy = false;
    }
  }

  async function handleExportJson() {
    syncBusy = true;
    try {
      const json = await syncApi.exportBackup();
      const filename = `vlearning-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const dest = await save({
        title: "Save JSON Backup",
        defaultPath: filename,
        filters: [{ name: "JSON Backup", extensions: ["json"] }],
      });
      if (!dest) return;
      await syncApi.writeBackupFile(dest, json);
      toast.success(`Exported backup to: ${dest}`, 5000);
    } catch (err) {
      toast.error(err);
    } finally {
      syncBusy = false;
    }
  }

  async function handleImportJson(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    syncBusy = true;
    try {
      const text = await file.text();
      const rep = await syncApi.importBackup(text);
      toast.success(`Restored: ${rep.decks} decks, ${rep.notes} notes.`);
      onRestored();
    } catch (err) {
      toast.error(err);
    } finally {
      syncBusy = false;
      input.value = "";
    }
  }

  async function handleWebDavPush() {
    syncBusy = true;
    try {
      await syncApi.saveWebDavSettings({
        url: webdavUrl,
        username: webdavUser,
        password: webdavPass,
      });
      await syncApi.pushWebDav();
      toast.success("Pushed backup to WebDAV!");
    } catch (err) {
      toast.error(err);
    } finally {
      syncBusy = false;
    }
  }

  async function handleWebDavPull() {
    syncBusy = true;
    try {
      await syncApi.saveWebDavSettings({
        url: webdavUrl,
        username: webdavUser,
        password: webdavPass,
      });
      const rep = await syncApi.pullWebDav();
      toast.success(`Pulled from WebDAV: ${rep.decks} decks, ${rep.notes} notes.`);
      onRestored();
    } catch (err) {
      toast.error(err);
    } finally {
      syncBusy = false;
    }
  }

  async function handleOpenExternal(url: string) {
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  onMount(() => {
    void loadTtsSettings();
    void loadAiSettings();
    void loadSyncSettings();
    void loadMediaStats();
    void getVersion()
      .then((v) => {
        appVersion = v;
      })
      .catch(() => {});
  });

  const sections: Array<{ id: SettingsSection; labelKey: TranslationKey; icon: typeof Palette }> = [
    { id: "appearance", labelKey: "settings.tabAppearance", icon: Palette },
    { id: "study", labelKey: "settings.tabStudy", icon: Sparkles },
    { id: "tts", labelKey: "settings.tabTts", icon: Volume2 },
    { id: "ai", labelKey: "settings.tabAi", icon: Sparkles },
    { id: "sync", labelKey: "settings.tabSync", icon: Cloud },
    { id: "about", labelKey: "settings.tabAbout", icon: Info },
  ];
</script>

<div class="space-y-6">
  <div>
    <h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
      {t("settings.title")}
    </h1>
    <p class="mt-1 text-xs text-muted sm:text-sm">{t("settings.subtitle")}</p>
  </div>

  <div class="grid gap-6 lg:grid-cols-[220px_1fr]">
    <!-- Section Navigation -->
    <div class="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
      {#each sections as sec (sec.id)}
        {@const Icon = sec.icon}
        {@const active = activeSection === sec.id}
        <button
          type="button"
          onclick={() => (activeSection = sec.id)}
          class="flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition {active
            ? 'bg-primary-soft text-primary'
            : 'text-muted hover:bg-surface hover:text-ink'}"
        >
          <Icon class="h-4 w-4 shrink-0" />
          <span>{t(sec.labelKey)}</span>
        </button>
      {/each}
    </div>

    <!-- Content Stage -->
    <div class="space-y-6">
      {#if activeSection === "appearance"}
        <!-- 6 Ergonomic Themes -->
        <div class="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-ink">{t("settings.themesTitle")}</h2>
              <p class="text-xs text-muted">{t("settings.themesSubtitle")}</p>
            </div>
            <button
              type="button"
              onclick={resetAppearance}
              class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
            >
              <RotateCcw class="h-3.5 w-3.5" />
              {t("common.resetDefault")}
            </button>
          </div>

          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {#each THEME_OPTIONS as th (th.id)}
              {@const active = appearance.theme === th.id}
              <button
                type="button"
                onclick={() => (appearance.theme = th.id)}
                class="flex flex-col justify-between rounded-2xl border p-3.5 text-left transition {active
                  ? 'border-2 border-primary ring-2 ring-primary/20'
                  : 'border-line hover:border-primary/50'}"
                style={`background-color: ${th.bg};`}
              >
                <div class="flex w-full items-center justify-between">
                  <div class="flex items-center gap-1.5">
                    <span
                      class="h-4 w-4 rounded-full border border-black/10"
                      style={`background-color: ${th.primary};`}
                    ></span>
                    <span
                      class="h-4 w-4 rounded-full border border-black/10"
                      style={`background-color: ${th.accent};`}
                    ></span>
                  </div>
                  {#if active}
                    <span
                      class="flex h-5 w-5 items-center justify-center rounded-full text-white"
                      style={`background-color: ${th.primary};`}
                    >
                      <Check class="h-3 w-3" />
                    </span>
                  {/if}
                </div>
                <div class="mt-3">
                  <p
                    class="text-xs font-bold"
                    style={`color: ${th.isDark ? "#F0F2FA" : "#202944"}`}
                  >
                    {th.name}
                  </p>
                  <p
                    class="mt-0.5 text-[11px]"
                    style={`color: ${th.isDark ? "#A4AEC3" : "#647087"}`}
                  >
                    {t(th.descKey as TranslationKey)}
                  </p>
                </div>
              </button>
            {/each}
          </div>

          <label
            class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-subtle bg-subtle p-3.5"
          >
            <div>
              <span class="block text-xs font-bold text-ink">{t("settings.autoSepiaLabel")}</span>
              <span class="text-[11px] text-muted">{t("settings.autoSepiaDesc")}</span>
            </div>
            <input
              type="checkbox"
              bind:checked={appearance.autoSepiaReader}
              class="h-4 w-4 rounded border-line accent-primary"
            />
          </label>
        </div>

        <!-- Study Mascot -->
        <div class="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div>
            <h3 class="text-sm font-bold text-ink">{t("settings.mascotTitle")}</h3>
            <p class="mt-0.5 text-xs text-muted">{t("settings.mascotDesc")}</p>
          </div>

          <label
            class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-subtle bg-subtle p-3.5"
          >
            <div>
              <span class="block text-xs font-bold text-ink"
                >{t("settings.mascotEnabledLabel")}</span
              >
              <span class="text-[11px] text-muted">{t("settings.mascotEnabledDesc")}</span>
            </div>
            <input
              type="checkbox"
              bind:checked={appearance.mascotEnabled}
              class="h-4 w-4 rounded border-line accent-primary"
            />
          </label>

          {#if MASCOT_SPECIES.length > 1}
            <div class="space-y-2">
              <span class="block text-xs font-bold text-ink"
                >{t("settings.mascotSpeciesLabel")}</span
              >
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {#each MASCOT_SPECIES as sp (sp.id)}
                  {@const selected = appearance.mascotSpecies === sp.id}
                  <button
                    type="button"
                    disabled={!appearance.mascotEnabled}
                    onclick={() => (appearance.mascotSpecies = sp.id)}
                    class="relative flex flex-col items-center gap-2.5 rounded-2xl border p-3 text-xs font-bold transition disabled:opacity-50 sm:p-4 {selected
                      ? 'border-primary bg-primary-soft/50 text-primary ring-2 ring-primary/20'
                      : 'border-line bg-subtle/60 text-muted hover:border-primary/40 hover:text-ink'}"
                  >
                    {#if selected}
                      <span
                        class="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-fg shadow-xs"
                      >
                        <Check class="h-3 w-3" />
                      </span>
                    {/if}
                    <div
                      class="flex h-24 w-full items-center justify-center rounded-xl bg-canvas/70 sm:h-28"
                    >
                      <MascotAvatar
                        species={sp.id}
                        mood={selected ? "celebrating" : "focused"}
                        stage={3}
                        size="md"
                        interactive={false}
                      />
                    </div>
                    <span class="truncate">{t(sp.labelKey)}</span>
                  </button>
                {/each}
              </div>
            </div>
          {/if}

          <div class="space-y-1.5">
            <label for="mascot-name-input" class="block text-xs font-bold text-ink">
              {t("settings.mascotNameLabel")}
            </label>
            <div class="flex items-center gap-2">
              <input
                id="mascot-name-input"
                type="text"
                maxlength={24}
                bind:value={appearance.mascotName}
                placeholder={t("settings.mascotNamePlaceholder")}
                disabled={!appearance.mascotEnabled}
                class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-medium text-ink outline-none transition focus:border-primary disabled:opacity-50"
              />
              {#if appearance.mascotName.trim() !== "" && appearance.mascotName !== DEFAULT_MASCOT_NAME}
                <button
                  type="button"
                  onclick={() => (appearance.mascotName = DEFAULT_MASCOT_NAME)}
                  class="shrink-0 rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-muted transition hover:border-primary/40 hover:text-ink"
                >
                  {t("settings.mascotResetName")}
                </button>
              {/if}
            </div>
            <p class="text-[11px] text-muted">{t("settings.mascotNameHint")}</p>
          </div>
        </div>

        <!-- Language & Typography -->
        <div class="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4"
          >
            <div>
              <h3 class="text-sm font-bold text-ink">{t("settings.languageLabel")}</h3>
              <p class="text-xs text-muted">{t("settings.languageDesc")}</p>
            </div>
            <div class="flex rounded-xl border border-line bg-subtle p-1">
              {#each SUPPORTED_LOCALES as loc (loc.id)}
                <button
                  type="button"
                  onclick={() => setLocale(loc.id as Locale)}
                  class="rounded-lg px-3 py-1.5 text-xs font-semibold transition {i18nState.locale ===
                  loc.id
                    ? 'bg-primary text-primary-fg shadow-xs'
                    : 'text-muted hover:text-ink'}"
                >
                  {loc.nativeLabel}
                </button>
              {/each}
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <span class="mb-1.5 block text-xs font-semibold text-ink">
                {t("settings.fontUiLabel")}
              </span>
              <Select options={GOOGLE_FONT_OPTIONS} bind:value={appearance.fontFamily} />
            </div>
            <div>
              <span class="mb-1.5 block text-xs font-semibold text-ink">
                {t("settings.fontIpaLabel")}
              </span>
              <Select options={IPA_FONT_OPTIONS} bind:value={appearance.ipaFontFamily} />
            </div>
          </div>

          <div>
            <div class="mb-2 flex items-center justify-between text-xs">
              <span class="font-semibold text-ink">{t("settings.fontSizeLabel")}</span>
              <span class="font-mono font-bold text-primary">{appearance.fontSize}px</span>
            </div>
            <div class="flex items-center gap-3">
              <input
                type="range"
                min="13"
                max="22"
                step="1"
                bind:value={appearance.fontSize}
                class="flex-1 accent-primary"
              />
              <div class="flex gap-1">
                {#each [14, 16, 18, 20] as sz (sz)}
                  <button
                    type="button"
                    onclick={() => (appearance.fontSize = sz)}
                    class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold {appearance.fontSize ===
                    sz
                      ? 'border-primary/40 bg-primary-soft text-primary'
                      : 'border-line bg-subtle text-muted hover:text-ink'}"
                  >
                    {sz}
                  </button>
                {/each}
              </div>
            </div>
          </div>

          <div class="rounded-xl border border-line-subtle bg-subtle p-4 text-center">
            <p class="text-lg font-extrabold text-ink">ubiquitous</p>
            <p class="mt-0.5 font-mono text-xs text-primary">/juːˈbɪk.wɪ.təs/ · [ˌʌbɪkˈwɪtɪ]</p>
            <p class="mt-1 text-xs font-medium text-teal">{t("settings.previewMeaning")}</p>
          </div>
        </div>
      {:else if activeSection === "study"}
        <div class="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div>
            <h2 class="text-sm font-bold text-ink">{t("settings.fsrsTitle")}</h2>
            <p class="mt-0.5 text-xs text-muted">{t("settings.fsrsDesc")}</p>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-ink">{t("settings.defaultRetention")}</span>
              <span class="font-mono font-bold text-primary">
                {appearance.defaultDesiredRetention}%
              </span>
            </div>
            <input
              type="range"
              min="80"
              max="97"
              step="1"
              bind:value={appearance.defaultDesiredRetention}
              class="w-full accent-primary"
            />
            <div class="flex justify-between text-[10px] text-muted">
              <span>80%</span>
              <span>90% (FSRS)</span>
              <span>97%</span>
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-semibold text-ink" for="default-new-cards">
              {t("settings.defaultNewPerDay")}
            </label>
            <input
              id="default-new-cards"
              type="number"
              min="1"
              max="500"
              bind:value={appearance.defaultNewCardsPerDay}
              class="w-40 rounded-xl border border-line bg-subtle px-3 py-2 font-mono text-xs font-bold text-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>

          <label
            class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-subtle bg-subtle p-3.5"
          >
            <div>
              <span class="block text-xs font-bold text-ink">{t("settings.autoPlayReveal")}</span>
              <span class="text-[11px] text-muted">{t("settings.autoPlayRevealDesc")}</span>
            </div>
            <input
              type="checkbox"
              bind:checked={appearance.autoPlayAudioOnReveal}
              class="h-4 w-4 rounded border-line accent-primary"
            />
          </label>
        </div>
      {:else if activeSection === "tts"}
        <form
          onsubmit={handleSaveTts}
          class="space-y-4 rounded-2xl border border-line bg-surface p-5 text-xs shadow-card"
        >
          <h2 class="text-sm font-bold text-ink">{t("settings.tabTts")}</h2>
          <div class="space-y-2.5">
            {#each orderedItems as item, idx (item.id)}
              {@const meta = ALL_PROVIDERS.find((p) => p.id === item.id)!}
              <div class="space-y-2 rounded-xl border border-line bg-subtle/60 px-3.5 py-3">
                <div class="flex items-start justify-between gap-3">
                  <label class="flex flex-1 cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onchange={() => toggleTtsItem(idx)}
                      class="mt-0.5 rounded border-line accent-primary"
                    />
                    <div>
                      <p class="font-bold text-ink">{idx + 1}. {meta.label}</p>
                      <p class="text-[11px] text-muted">{meta.desc}</p>
                    </div>
                  </label>

                  <div class="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={testingTtsId !== null}
                      onclick={() => handlePreviewTts(meta)}
                      class="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-primary/50 hover:text-primary disabled:opacity-40"
                    >
                      <Volume2 class="h-3 w-3 text-primary" />
                      {testingTtsId === meta.id ? "..." : "Test"}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onclick={() => moveTtsItem(idx, -1)}
                      class="rounded-lg border border-line bg-surface p-1 text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedItems.length - 1}
                      onclick={() => moveTtsItem(idx, 1)}
                      class="rounded-lg border border-line bg-surface p-1 text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {#if meta.voices.length > 0}
                  <div class="flex items-center gap-2 pl-6">
                    <span class="shrink-0 text-[11px] text-muted">Voice:</span>
                    <Select
                      options={meta.voices}
                      bind:value={providerVoices[meta.id]}
                      class="w-52"
                    />
                  </div>
                {/if}
              </div>
            {/each}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={testingTtsId !== null}
              onclick={handleTestFallback}
              class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-3.5 py-2 font-semibold text-ink hover:border-primary/40 disabled:opacity-50"
            >
              <Volume2 class="h-3.5 w-3.5 text-primary" />
              {testingTtsId === "fallback" ? "Playing..." : "Test Fallback"}
            </button>
            <button
              type="submit"
              disabled={ttsSaving}
              class="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              {ttsSaving ? t("common.saving") : t("common.save")}
            </button>
          </div>
        </form>
      {:else if activeSection === "ai"}
        <div class="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 class="text-sm font-bold text-ink">{t("settings.tabAi")}</h2>
          <div class="grid grid-cols-4 gap-1.5 rounded-xl border border-line bg-subtle p-1">
            {#each ["gemini", "openai", "ollama", "custom"] as const as pid (pid)}
              <button
                type="button"
                onclick={() => selectAiProvider(pid)}
                class="rounded-lg px-2 py-1.5 text-xs font-semibold transition {aiProvider === pid
                  ? 'bg-primary text-primary-fg'
                  : 'text-muted hover:text-ink'}"
              >
                {pid === "custom"
                  ? "Custom"
                  : pid === "gemini"
                    ? "Gemini"
                    : pid === "openai"
                      ? "OpenAI"
                      : "Ollama"}
              </button>
            {/each}
          </div>

          <form onsubmit={handleSaveAi} class="space-y-3.5">
            <div>
              <label class="mb-1 block text-xs font-semibold text-ink" for="ai-url">Base URL</label>
              <input
                id="ai-url"
                type="text"
                bind:value={aiBaseUrl}
                oninput={() => (aiProvider = detectAiProvider(aiBaseUrl))}
                class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1 block text-xs font-semibold text-ink" for="ai-key">
                API Key {aiProvider === "ollama" ? "(optional for Ollama)" : ""}
              </label>
              <div class="flex gap-2">
                <input
                  id="ai-key"
                  type="password"
                  bind:value={aiApiKey}
                  placeholder={aiProvider === "gemini" ? "AIza..." : "sk-..."}
                  class="flex-1 rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onclick={handleTestAndFetchModels}
                  disabled={aiTesting}
                  class="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-xs font-semibold text-primary hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw class="h-3.5 w-3.5 {aiTesting ? 'animate-spin' : ''}" />
                  {aiTesting ? "Testing..." : "Test & Fetch"}
                </button>
              </div>
            </div>

            <div>
              <label class="mb-1 block text-xs font-semibold text-ink" for="ai-model">Model</label>
              {#if availableModels.length > 0}
                <Select
                  options={availableModels.map((m) => ({ value: m, label: m }))}
                  bind:value={aiModel}
                />
              {:else}
                <input
                  id="ai-model"
                  type="text"
                  bind:value={aiModel}
                  class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              {/if}
            </div>

            <div class="flex justify-end pt-2">
              <button
                type="submit"
                disabled={aiSaving}
                class="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                {aiSaving ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        </div>
      {:else if activeSection === "sync"}
        <div class="space-y-4">
          <!-- Google Drive -->
          <div class="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h3 class="text-xs font-bold tracking-wider text-ink uppercase">
                  Google Drive (App Data)
                </h3>
                <p class="mt-0.5 text-[11px] text-muted">
                  {#if gdriveConnected}
                    Connected: <span class="font-semibold text-teal"
                      >{gdriveEmail || "Google Account"}</span
                    >
                  {:else}
                    Private encrypted app folder in your Google Drive.
                  {/if}
                </p>
                {#if gdriveConnected}
                  <p class="mt-0.5 text-[11px] text-muted">
                    {#if loadingBackupInfo}
                      Checking Drive backup...
                    {:else if gdriveBackupInfo?.exists}
                      Last backup: <span class="text-ink"
                        >{formatBackupTime(gdriveBackupInfo.modifiedTime)}</span
                      >
                      {#if gdriveBackupInfo.sizeBytes !== null}
                        ({formatBytes(gdriveBackupInfo.sizeBytes)})
                      {/if}
                    {:else if gdriveBackupInfo}
                      No backup found on Google Drive yet.
                    {/if}
                  </p>
                {/if}
              </div>
              <button
                type="button"
                onclick={() => (showGdriveConfig = !showGdriveConfig)}
                class="text-[11px] font-semibold text-primary hover:underline"
              >
                {showGdriveConfig ? "Hide OAuth ID" : "OAuth Config"}
              </button>
            </div>

            {#if showGdriveConfig}
              <div class="space-y-2">
                <input
                  type="text"
                  bind:value={gdriveClientId}
                  placeholder="Google OAuth Client ID (Desktop App)"
                  class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
                <input
                  type="password"
                  bind:value={gdriveClientSecret}
                  placeholder="Client Secret (optional)"
                  class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            {/if}

            {#if gdriveConnected}
              {#if driveConflictTime}
                <div class="space-y-2 rounded-xl border border-amber/40 bg-amber-soft p-3">
                  <div class="flex items-start gap-2 text-xs text-amber">
                    <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      Newer backup on Drive ({formatBackupTime(driveConflictTime)}). Choose action:
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onclick={handleGoogleMerge}
                      class="rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-fg"
                    >
                      Smart Merge
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onclick={handleGooglePull}
                      class="rounded-lg bg-teal px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Pull Remote
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onclick={() => handleGooglePush(true)}
                      class="rounded-lg border border-amber/40 px-3 py-1.5 text-[11px] font-semibold text-amber"
                    >
                      Force Push
                    </button>
                  </div>
                </div>
              {/if}

              <label class="flex cursor-pointer items-center justify-between gap-2 text-xs">
                <span class="text-ink">Auto-sync to Google Drive on changes</span>
                <input
                  type="checkbox"
                  checked={gdriveAutoSync}
                  onchange={handleToggleAutoSync}
                  class="h-4 w-4 rounded border-line accent-primary"
                />
              </label>

              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onclick={() => handleGooglePush(false)}
                  class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft py-2 text-xs font-semibold text-primary"
                >
                  <CloudUpload class="h-3.5 w-3.5" />
                  Push to Drive
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onclick={handleGooglePull}
                  class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal/30 bg-teal-soft py-2 text-xs font-semibold text-teal"
                >
                  <CloudDownload class="h-3.5 w-3.5" />
                  Restore
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onclick={handleGoogleLogout}
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
                >
                  <LogOut class="h-3.5 w-3.5" />
                </button>
              </div>
            {:else if gdriveLoggingIn}
              <div class="flex gap-2">
                <div
                  class="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-subtle px-4 py-2 text-xs font-semibold text-ink"
                >
                  <LogIn class="h-3.5 w-3.5" />
                  Waiting for browser auth...
                </div>
                <button
                  type="button"
                  onclick={handleCancelGoogleLogin}
                  class="rounded-xl border border-line px-3.5 py-2 text-xs font-semibold text-muted"
                >
                  {t("common.cancel")}
                </button>
              </div>
            {:else}
              <button
                type="button"
                disabled={syncBusy}
                onclick={handleGoogleLogin}
                class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                <LogIn class="h-3.5 w-3.5" />
                Sign in with Google
              </button>
            {/if}
          </div>

          <!-- Local JSON & Snapshots -->
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h3 class="text-xs font-bold tracking-wider text-ink uppercase">JSON Backup</h3>
              <div class="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onclick={handleExportJson}
                  class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
                >
                  <Download class="h-3.5 w-3.5" />
                  Export JSON
                </button>
                <label
                  class="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary/40"
                >
                  <Upload class="h-3.5 w-3.5" />
                  Import JSON
                  <input type="file" accept=".json" onchange={handleImportJson} class="hidden" />
                </label>
              </div>
            </div>

            <div class="space-y-2.5 rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <History class="h-3.5 w-3.5 text-primary" />
                  <h3 class="text-xs font-bold tracking-wider text-ink uppercase">
                    Local Snapshots
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={syncBusy}
                  onclick={handleCreateLocalBackup}
                  class="text-[11px] font-semibold text-primary hover:underline"
                >
                  + Snapshot
                </button>
              </div>

              {#if localBackups.length === 0}
                <p class="text-[11px] text-muted">No local snapshots yet.</p>
              {:else}
                <div class="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {#each localBackups as snap (snap.filename)}
                    <div
                      class="flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-subtle px-2.5 py-1.5 text-[11px]"
                    >
                      <span class="truncate font-medium text-ink">
                        {new Date(snap.createdAt).toLocaleDateString()} · {formatBytes(
                          snap.sizeBytes,
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={syncBusy}
                        onclick={() => handleRestoreLocalBackup(snap.filename)}
                        class="shrink-0 rounded border border-line bg-surface px-2 py-0.5 font-semibold text-primary hover:bg-primary-soft"
                      >
                        Restore
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </div>

          <!-- Offline Media Storage Cleanup -->
          <div class="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <h3 class="text-xs font-bold tracking-wider text-ink uppercase">
                  {t("settings.media.title")}
                </h3>
                <p class="mt-1 text-xs text-muted">
                  {#if mediaStats}
                    {t("settings.media.summary", {
                      totalFiles: mediaStats.totalFiles,
                      totalSize: formatBytes(mediaStats.totalBytes),
                      orphanFiles: mediaStats.orphanFiles,
                      orphanSize: formatBytes(mediaStats.orphanBytes),
                    })}
                  {:else}
                    {t("common.loading")}
                  {/if}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={mediaBusy}
                  onclick={loadMediaStats}
                  class="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 disabled:opacity-50"
                >
                  <RefreshCw class="h-3.5 w-3.5" />
                  {t("settings.media.scan")}
                </button>
                <button
                  type="button"
                  disabled={mediaBusy || !mediaStats || mediaStats.orphanFiles === 0}
                  onclick={() => (confirmCleanMedia = true)}
                  class="inline-flex items-center gap-1.5 rounded-xl border border-coral/30 bg-coral-soft px-3 py-1.5 text-xs font-semibold text-coral hover:opacity-90 disabled:opacity-40"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  {t("settings.media.clean")}
                </button>
              </div>
            </div>
            {#if mediaStats?.mediaDir}
              <div
                class="rounded-xl border border-line-subtle bg-subtle px-3 py-2 font-mono text-[11px] break-all text-muted select-all"
              >
                {t("settings.media.folderLabel")}
                {mediaStats.mediaDir}
              </div>
            {/if}
          </div>

          <!-- WebDAV -->
          <div class="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 class="text-xs font-bold tracking-wider text-ink uppercase">
              WebDAV Cloud Sync (Nextcloud / NAS)
            </h3>
            <input
              type="text"
              bind:value={webdavUrl}
              placeholder="https://cloud.example.com/remote.php/dav/files/user/vlearning"
              class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
            />
            <div class="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                bind:value={webdavUser}
                placeholder="Username"
                class="rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
              />
              <input
                type="password"
                bind:value={webdavPass}
                placeholder="App Password"
                class="rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>
            <div class="flex gap-2.5">
              <button
                type="button"
                disabled={syncBusy}
                onclick={handleWebDavPush}
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft py-2 text-xs font-semibold text-primary"
              >
                <CloudUpload class="h-3.5 w-3.5" />
                Push
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onclick={handleWebDavPull}
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal/30 bg-teal-soft py-2 text-xs font-semibold text-teal"
              >
                <CloudDownload class="h-3.5 w-3.5" />
                Pull
              </button>
            </div>
          </div>
        </div>
      {:else if activeSection === "about"}
        <!-- About V-Learning (English only as requested) -->
        <div class="space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
          <div class="flex items-center gap-3.5">
            <img src="/logo.png" alt="V-Learning" class="h-14 w-14 rounded-2xl shadow-card" />
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-xl font-extrabold text-ink">V-Learning</h2>
                <span
                  class="rounded-full bg-primary-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-primary"
                >
                  v{appVersion}
                </span>
              </div>
              <p class="text-xs text-muted">
                Offline-first English Vocabulary & Smart Reading Workspace
              </p>
            </div>
          </div>

          <p class="text-xs leading-relaxed text-ink">
            V-Learning is a cross-platform language acquisition workspace built around the
            <strong>FSRS</strong> spaced repetition algorithm, an offline SQLite FTS5 dictionary, a multi-source
            Immersion (PDF, EPUB, Web Articles, YouTube transcripts, SRT/VTT), Dictation & Shadowing tools,
            AI sentence practice, and reflex mini-games.
          </p>

          <div class="rounded-xl border border-line-subtle bg-subtle p-4 text-xs">
            <div class="flex items-center gap-2 font-bold text-ink">
              <Info class="h-4 w-4 text-primary" />
              Technology Stack
            </div>
            <p class="mt-1.5 text-muted">
              Tauri v2 · Rust · SQLite (FTS5) · Svelte 5 · SvelteKit · Tailwind CSS v4 · pdf.js
            </p>
          </div>

          <div class="space-y-2 rounded-xl border border-line-subtle bg-subtle p-4 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-2 font-bold text-ink">
                <Scale class="h-4 w-4 text-teal" />
                License & Attribution
              </span>
              <button
                type="button"
                onclick={() => handleOpenExternal(LICENSE_URL)}
                class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
              >
                View LICENSE
                <ExternalLink class="h-3 w-3" />
              </button>
            </div>
            <p class="leading-relaxed text-muted">
              <strong class="text-ink">V-Learning Personal & Non-Commercial License</strong> — Free for
              personal, educational, and non-commercial use. Offline dictionary packs comply with their
              respective open-source licenses (Kaikki.org CC BY-SA 4.0, Open English WordNet CC BY 4.0,
              CMUdict, SCOWL, GCIDE).
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onclick={handleManualUpdateCheck}
              disabled={checkingUpdate}
              class="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft px-4 py-2 text-xs font-semibold text-primary transition hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw class="h-3.5 w-3.5 {checkingUpdate ? 'animate-spin' : ''}" />
              {checkingUpdate ? t("app.checkingUpdate") : t("app.checkUpdate")}
            </button>

            <button
              type="button"
              onclick={() => handleOpenExternal(REPO_URL)}
              class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-subtle px-4 py-2 text-xs font-semibold text-ink transition hover:border-primary/50 hover:text-primary"
            >
              <ExternalLink class="h-3.5 w-3.5" />
              GitHub: david-roark/v-learning
            </button>
          </div>

          {#if updateResult?.hasUpdate}
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary-soft px-3.5 py-2.5 text-xs"
            >
              <span class="font-semibold text-ink">
                {t("app.updateAvailable", { version: updateResult.latestVersion })}
              </span>
              <button
                type="button"
                onclick={() => handleOpenExternal(updateResult!.releaseUrl)}
                class="rounded-lg bg-primary px-3 py-1 font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {t("app.updateDownload")}
              </button>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>

{#if confirmCleanMedia && mediaStats}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) confirmCleanMedia = false;
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-popover"
    >
      <div class="flex items-start gap-3">
        <div class="rounded-xl bg-coral-soft p-2.5 text-coral">
          <Trash2 class="h-5 w-5" />
        </div>
        <div class="flex-1">
          <h3 class="text-base font-bold text-ink">{t("settings.media.confirmTitle")}</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-muted">
            {t("settings.media.confirmDesc", {
              count: mediaStats.orphanFiles,
              size: formatBytes(mediaStats.orphanBytes),
            })}
          </p>
        </div>
      </div>
      <div class="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onclick={() => (confirmCleanMedia = false)}
          class="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          disabled={mediaBusy}
          onclick={handleCleanupMedia}
          class="rounded-xl bg-coral px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {t("settings.media.confirmBtn")}
        </button>
      </div>
    </div>
  </div>
{/if}
