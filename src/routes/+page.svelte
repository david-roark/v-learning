<script lang="ts">
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { Flame, GraduationCap, Plus, Search, Sparkles, Upload, X } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { analyticsApi } from "$lib/features/analytics/api";
  import AnalyticsView from "$lib/features/analytics/AnalyticsView.svelte";
  import { appearance, applyAppearance } from "$lib/features/appearance/appearance.svelte";
  import NoteFormModal from "$lib/features/card-editor/components/NoteFormModal.svelte";
  import DashboardView from "$lib/features/dashboard/DashboardView.svelte";
  import { decksApi } from "$lib/features/decks/api";
  import BulkImportModal from "$lib/features/decks/components/BulkImportModal.svelte";
  import DeckList from "$lib/features/decks/components/DeckList.svelte";
  import DeckModal from "$lib/features/decks/components/DeckModal.svelte";
  import DeckWordsView from "$lib/features/decks/components/DeckWordsView.svelte";
  import StarterDecksModal from "$lib/features/decks/components/StarterDecksModal.svelte";
  import WordExplorerView from "$lib/features/decks/components/WordExplorerView.svelte";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import DictionaryView from "$lib/features/dictionary/components/DictionaryView.svelte";
  import MiniGameView from "$lib/features/games/MiniGameView.svelte";
  import ReaderView from "$lib/features/reader/ReaderView.svelte";
  import SettingsView from "$lib/features/settings/SettingsView.svelte";
  import { studyApi } from "$lib/features/study/api";
  import StudySession from "$lib/features/study/components/StudySession.svelte";
  import Sidebar, { type NavTab } from "$lib/shared/components/Sidebar.svelte";
  import { i18nState, setLocale, t } from "$lib/shared/i18n/i18n.svelte";
  import { invokeCmd } from "$lib/shared/tauri";
  import type {
    AnalyticsSummary,
    AppUpdateInfo,
    DailyStats,
    DeckWithStats,
  } from "$lib/shared/types";

  let decks = $state<DeckWithStats[]>([]);
  let stats = $state<DailyStats>({ reviewedToday: 0, newLearnedToday: 0, dueRemaining: 0 });
  let analytics = $state<AnalyticsSummary | null>(null);
  let loading = $state(true);

  let activeTab = $state<NavTab>("dashboard");
  let activeDeck = $state<DeckWithStats | null>(null);
  let decksSubView = $state<"decks" | "explorer">("decks");
  let managingDeck = $state<DeckWithStats | null>(null);
  let readerFocusMode = $state(false);
  let availableUpdate = $state<AppUpdateInfo | null>(null);
  let showDictV2Notice = $state(false);
  let showStarterModal = $state(false);
  let openDictPackSignal = $state(0);

  function openDictPackManager() {
    showDictV2Notice = false;
    selectTab("dictionary");
    openDictPackSignal += 1;
  }

  let showDeckModal = $state(false);
  let editingDeck = $state<DeckWithStats | null>(null);
  let showImportModal = $state(false);
  let showQuickSearch = $state(false);
  let quickSearchQuery = $state("");
  let quickSearchInput = $state<HTMLInputElement | null>(null);

  let addCardTarget = $state<DeckWithStats | null>(null);

  // Auto-apply Warm Sepia in Smart Reader if enabled
  $effect(() => {
    if (activeTab === "reader" && appearance.autoSepiaReader && !activeDeck) {
      applyAppearance(appearance, "sepia");
    } else {
      applyAppearance(appearance);
    }
  });

  const matchingDecks = $derived.by(() => {
    const q = quickSearchQuery.trim().toLowerCase();
    if (!q) return decks.slice(0, 5);
    return decks.filter((d) => d.name.toLowerCase().includes(q)).slice(0, 6);
  });

  async function refreshDashboard() {
    loading = true;
    try {
      const [deckList, daily, summary] = await Promise.all([
        decksApi.list(),
        studyApi.getDailyStats(),
        analyticsApi.getSummary("__ALL__").catch(() => null),
      ]);
      decks = deckList;
      stats = daily;
      analytics = summary;
      if (managingDeck) {
        managingDeck = deckList.find((d) => d.id === managingDeck?.id) ?? null;
      }
    } finally {
      loading = false;
    }
  }

  async function handleDeleteDeck(deck: DeckWithStats) {
    await decksApi.remove(deck.id);
    await refreshDashboard();
  }

  async function handleExitStudy() {
    activeDeck = null;
    await refreshDashboard();
  }

  function selectTab(tab: NavTab) {
    activeTab = tab;
    if (tab !== "reader") readerFocusMode = false;
    if (tab !== "decks") managingDeck = null;
  }

  function openQuickSearch() {
    showQuickSearch = true;
    quickSearchQuery = "";
    setTimeout(() => quickSearchInput?.focus(), 20);
  }

  function handleGlobalShortcut(e: KeyboardEvent) {
    if (activeDeck) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (showQuickSearch) showQuickSearch = false;
      else openQuickSearch();
      return;
    }
    if (showQuickSearch && e.key === "Escape") {
      showQuickSearch = false;
      return;
    }
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === "1") selectTab("dashboard");
    else if (e.key === "2") selectTab("decks");
    else if (e.key === "3") selectTab("dictionary");
    else if (e.key === "4") selectTab("reader");
    else if (e.key === "5") selectTab("games");
    else if (e.key === "6") selectTab("analytics");
    else if (e.key === "7") selectTab("settings");
  }

  onMount(() => {
    refreshDashboard();
    const onRestored = () => {
      void refreshDashboard();
    };
    window.addEventListener("vlearning:data-restored", onRestored);

    let cancelled = false;
    const updateTimer = setTimeout(() => {
      void (async () => {
        try {
          const info = await invokeCmd<AppUpdateInfo>("check_app_update");
          if (cancelled || !info.hasUpdate) return;
          const dismissed =
            typeof localStorage !== "undefined"
              ? localStorage.getItem("vlearning:dismissed_update")
              : null;
          if (dismissed !== info.latestVersion) {
            availableUpdate = info;
          }
        } catch {
          // Offline or GitHub unreachable — stay silent
        }
      })();
      void (async () => {
        try {
          const pack = await dictionaryApi.getPackInfo();
          if (cancelled) return;
          const dismissedV2 =
            typeof localStorage !== "undefined"
              ? localStorage.getItem("vlearning:dismissed_dict_v2")
              : null;
          if (pack.installed && pack.needsV2Upgrade && dismissedV2 !== "1") {
            showDictV2Notice = true;
          }
        } catch {
          // ignore
        }
      })();
    }, 1500);

    return () => {
      cancelled = true;
      clearTimeout(updateTimer);
      window.removeEventListener("vlearning:data-restored", onRestored);
    };
  });

  function dismissDictV2Notice() {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("vlearning:dismissed_dict_v2", "1");
    }
    showDictV2Notice = false;
  }

  function dismissUpdateBanner() {
    if (availableUpdate && typeof localStorage !== "undefined") {
      localStorage.setItem("vlearning:dismissed_update", availableUpdate.latestVersion);
    }
    availableUpdate = null;
  }

  async function openUpdateRelease() {
    if (!availableUpdate) return;
    try {
      await openUrl(availableUpdate.releaseUrl);
    } catch {
      window.open(availableUpdate.releaseUrl, "_blank", "noopener,noreferrer");
    }
  }
</script>

<svelte:window onkeydown={handleGlobalShortcut} />

{#if activeDeck}
  <div class="min-h-screen overflow-y-auto bg-canvas px-3 py-4 sm:px-6 sm:py-8">
    <StudySession
      deck={activeDeck}
      matureCards={analytics?.matureCards ?? 0}
      onExit={handleExitStudy}
    />
  </div>
{:else}
  <div class="flex h-screen overflow-hidden bg-canvas">
    {#if !readerFocusMode}
      <Sidebar {activeTab} onSelectTab={selectTab} />
    {/if}

    <div class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <!-- Slim Sticky Topbar (Desktop) -->
      {#if !readerFocusMode}
        <header
          class="hidden h-13 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface/85 px-6 backdrop-blur-md md:flex"
        >
          <button
            type="button"
            onclick={openQuickSearch}
            class="flex w-full max-w-sm items-center justify-between gap-2 rounded-xl border border-line bg-subtle/70 px-3 py-1.5 text-xs text-muted transition hover:border-primary/40 hover:text-ink"
          >
            <span class="flex items-center gap-2 truncate">
              <Search class="h-3.5 w-3.5 shrink-0" />
              <span class="truncate">{t("nav.searchTrigger")}</span>
            </span>
            <kbd
              class="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-subtle-ink"
            >
              ^K
            </kbd>
          </button>

          <div class="flex items-center gap-2.5">
            {#if analytics && analytics.streakDays > 0}
              <span
                class="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2.5 py-1 text-xs font-bold text-amber"
              >
                <Flame class="h-3.5 w-3.5" />
                {analytics.streakDays}d
              </span>
            {/if}

            <button
              type="button"
              onclick={() => setLocale(i18nState.locale === "vi" ? "en" : "vi")}
              class="rounded-xl border border-line bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-ink transition hover:border-primary/40 hover:text-primary"
            >
              {i18nState.locale.toUpperCase()}
            </button>
          </div>
        </header>
      {/if}

      <!-- Scrollable Main Workspace -->
      <main
        class="flex-1 overflow-y-auto px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-24 sm:px-6 sm:pt-6 md:pb-8"
      >
        <div class="mx-auto w-full {readerFocusMode ? 'max-w-5xl' : 'max-w-7xl'}">
          {#if availableUpdate}
            <div
              class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary-soft px-4 py-3 text-xs shadow-xs"
            >
              <div class="flex items-center gap-2.5">
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg"
                >
                  <Sparkles class="h-3.5 w-3.5" />
                </span>
                <div>
                  <p class="font-bold text-ink">
                    {t("app.updateAvailable", { version: availableUpdate.latestVersion })}
                  </p>
                  <p class="text-[11px] text-muted">
                    {t("app.updateCurrent", { current: availableUpdate.currentVersion })}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onclick={openUpdateRelease}
                  class="rounded-xl bg-primary px-3 py-1.5 font-semibold text-primary-fg transition hover:bg-primary-hover"
                >
                  {t("app.updateDownload")}
                </button>
                <button
                  type="button"
                  onclick={dismissUpdateBanner}
                  class="rounded-xl border border-line bg-surface px-2.5 py-1.5 font-semibold text-muted transition hover:text-ink"
                >
                  {t("app.updateDismiss")}
                </button>
              </div>
            </div>
          {/if}
          {#if showDictV2Notice}
            <div
              class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/30 bg-amber-soft px-4 py-3 text-xs shadow-xs"
            >
              <div>
                <p class="font-bold text-ink">{t("dict.v2UpdateTitle")}</p>
                <p class="text-[11px] text-muted">{t("dict.v2UpdateDesc")}</p>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onclick={openDictPackManager}
                  class="rounded-xl bg-amber px-3 py-1.5 font-semibold text-white transition hover:opacity-90"
                >
                  {t("dict.openPackManager")}
                </button>
                <button
                  type="button"
                  onclick={dismissDictV2Notice}
                  class="rounded-xl border border-line bg-surface px-2.5 py-1.5 font-semibold text-muted transition hover:text-ink"
                >
                  {t("app.updateDismiss")}
                </button>
              </div>
            </div>
          {/if}
          {#if activeTab === "dashboard"}
            <DashboardView
              {decks}
              {stats}
              {analytics}
              onStudyDeck={(deck) => (activeDeck = deck)}
              onNavigate={selectTab}
              onCreateDeck={() => (showDeckModal = true)}
              onOpenImport={() => (showImportModal = true)}
            />
          {:else if activeTab === "decks"}
            {#if managingDeck}
              <DeckWordsView
                deck={managingDeck}
                onBack={() => (managingDeck = null)}
                onStudy={(deck) => (activeDeck = deck)}
                onChanged={refreshDashboard}
              />
            {:else}
              <div class="space-y-5">
                <div class="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                      {decksSubView === "decks" ? t("decks.title") : t("explorer.title")}
                    </h1>
                    <p class="mt-1 text-xs text-muted sm:text-sm">
                      {decksSubView === "decks" ? t("decks.subtitle") : t("explorer.subtitle")}
                    </p>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <div class="flex rounded-xl border border-line bg-surface p-1 text-xs">
                      <button
                        type="button"
                        onclick={() => (decksSubView = "decks")}
                        class="rounded-lg px-3 py-1.5 font-semibold transition {decksSubView ===
                        'decks'
                          ? 'bg-primary text-primary-fg shadow-xs'
                          : 'text-muted hover:text-ink'}"
                      >
                        {t("decks.tabDecks")}
                      </button>
                      <button
                        type="button"
                        onclick={() => (decksSubView = "explorer")}
                        class="rounded-lg px-3 py-1.5 font-semibold transition {decksSubView ===
                        'explorer'
                          ? 'bg-primary text-primary-fg shadow-xs'
                          : 'text-muted hover:text-ink'}"
                      >
                        {t("decks.tabExplorer")}
                      </button>
                    </div>

                    <button
                      type="button"
                      onclick={() => (showStarterModal = true)}
                      class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink shadow-xs transition hover:border-primary/50 hover:bg-subtle"
                    >
                      <GraduationCap class="h-3.5 w-3.5 text-teal" />
                      {t("decks.starterPacks")}
                    </button>
                    <button
                      type="button"
                      onclick={() => (showImportModal = true)}
                      class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink shadow-xs transition hover:border-primary/50 hover:bg-subtle"
                    >
                      <Upload class="h-3.5 w-3.5 text-primary" />
                      {t("decks.bulkImport")}
                    </button>
                    <button
                      type="button"
                      onclick={() => (showDeckModal = true)}
                      class="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg shadow-xs transition hover:bg-primary-hover"
                    >
                      <Plus class="h-3.5 w-3.5" />
                      {t("decks.newDeck")}
                    </button>
                  </div>
                </div>

                {#if decksSubView === "explorer"}
                  <WordExplorerView {decks} onChanged={refreshDashboard} />
                {:else if loading}
                  <div class="py-12 text-center text-sm text-muted">{t("common.loading")}</div>
                {:else}
                  <DeckList
                    {decks}
                    onStudy={(deck) => (activeDeck = deck)}
                    onAddCard={(deck) => (addCardTarget = deck)}
                    onManageNotes={(deck) => (managingDeck = deck)}
                    onEditDeck={(deck) => (editingDeck = deck)}
                    onDelete={handleDeleteDeck}
                    onCreateDeck={() => (showDeckModal = true)}
                  />
                {/if}
              </div>
            {/if}
          {:else if activeTab === "dictionary"}
            <DictionaryView
              {decks}
              onCardAdded={refreshDashboard}
              openPackSignal={openDictPackSignal}
              onPackChanged={(info) => {
                showDictV2Notice = info.installed && Boolean(info.needsV2Upgrade);
              }}
            />
          {:else if activeTab === "analytics"}
            <AnalyticsView {decks} />
          {:else if activeTab === "games"}
            <MiniGameView {decks} />
          {:else if activeTab === "settings"}
            <SettingsView onRestored={refreshDashboard} />
          {/if}

          <div class={activeTab === "reader" ? "" : "hidden"}>
            <ReaderView
              {decks}
              onCardAdded={refreshDashboard}
              focusMode={readerFocusMode}
              onToggleFocus={() => (readerFocusMode = !readerFocusMode)}
            />
          </div>
        </div>
      </main>
    </div>
  </div>
{/if}

<!-- Quick Search Command Modal (Ctrl+K) -->
{#if showQuickSearch}
  <div
    class="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-20 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) showQuickSearch = false;
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-elevated shadow-popover"
    >
      <div class="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <Search class="h-4 w-4 text-primary" />
        <input
          bind:this={quickSearchInput}
          type="text"
          bind:value={quickSearchQuery}
          placeholder={t("search.placeholder")}
          class="flex-1 bg-transparent text-sm text-ink placeholder-subtle-ink focus:outline-none"
        />
        <button
          type="button"
          onclick={() => (showQuickSearch = false)}
          class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="max-h-72 space-y-2 overflow-y-auto p-3">
        {#if matchingDecks.length > 0}
          <p class="px-2 text-[10px] font-bold tracking-wider text-muted uppercase">
            {t("search.decksSection")}
          </p>
          {#each matchingDecks as d (d.id)}
            <button
              type="button"
              onclick={() => {
                showQuickSearch = false;
                activeDeck = d;
              }}
              class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition hover:bg-primary-soft"
            >
              <span class="font-bold text-ink">{d.name}</span>
              <span class="rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber">
                {t("search.dueBadge", { count: d.dueCount + d.newCount })}
              </span>
            </button>
          {/each}
        {/if}

        {#if quickSearchQuery.trim()}
          <button
            type="button"
            onclick={() => {
              showQuickSearch = false;
              selectTab("dictionary");
            }}
            class="flex w-full items-center gap-2 rounded-xl border border-line-subtle bg-subtle px-3 py-2.5 text-left text-xs font-semibold text-primary hover:bg-primary-soft"
          >
            <Search class="h-3.5 w-3.5" />
            {t("search.lookupAction", { query: quickSearchQuery.trim() })}
          </button>
        {:else if matchingDecks.length === 0}
          <p class="py-6 text-center text-xs text-muted">{t("search.empty")}</p>
        {/if}
      </div>
    </div>
  </div>
{/if}

<DeckModal
  open={showDeckModal || editingDeck !== null}
  editDeck={editingDeck}
  onClose={() => {
    showDeckModal = false;
    editingDeck = null;
  }}
  onCreated={refreshDashboard}
/>

{#if showStarterModal}
  <StarterDecksModal
    onCreated={refreshDashboard}
    onOpenDictPack={openDictPackManager}
    onClose={() => (showStarterModal = false)}
  />
{/if}

<BulkImportModal
  open={showImportModal}
  {decks}
  onClose={() => (showImportModal = false)}
  onImported={refreshDashboard}
/>

{#if addCardTarget}
  <NoteFormModal
    open={true}
    deckId={addCardTarget.id}
    deckName={addCardTarget.name}
    onClose={() => (addCardTarget = null)}
    onSaved={refreshDashboard}
  />
{/if}
