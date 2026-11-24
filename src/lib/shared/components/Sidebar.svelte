<script lang="ts">
  import {
    BarChart3,
    BookA,
    BookOpenText,
    Gamepad2,
    LayoutDashboard,
    Layers,
    MoreHorizontal,
    PanelLeftClose,
    PanelLeftOpen,
    Settings,
  } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { t, type TranslationKey } from "$lib/shared/i18n/i18n.svelte";

  export type NavTab =
    | "dashboard"
    | "decks"
    | "dictionary"
    | "reader"
    | "games"
    | "analytics"
    | "settings";

  interface Props {
    activeTab: NavTab;
    onSelectTab: (tab: NavTab) => void;
  }

  let { activeTab, onSelectTab }: Props = $props();

  let showMobileMore = $state(false);
  let collapsed = $state(false);

  const COLLAPSE_KEY = "vlearning_sidebar_collapsed";

  function toggleCollapsed() {
    collapsed = !collapsed;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    }
  }

  onMount(() => {
    if (typeof localStorage !== "undefined") {
      collapsed = localStorage.getItem(COLLAPSE_KEY) === "1";
    }
  });

  const workspaceItems: Array<{
    id: NavTab;
    labelKey: TranslationKey;
    shortcut: string;
    icon: typeof Layers;
  }> = [
    { id: "dashboard", labelKey: "nav.dashboard", shortcut: "1", icon: LayoutDashboard },
    { id: "decks", labelKey: "nav.decks", shortcut: "2", icon: Layers },
    { id: "dictionary", labelKey: "nav.dictionary", shortcut: "3", icon: BookA },
    { id: "reader", labelKey: "nav.reader", shortcut: "4", icon: BookOpenText },
    { id: "games", labelKey: "nav.games", shortcut: "5", icon: Gamepad2 },
    { id: "analytics", labelKey: "nav.analytics", shortcut: "6", icon: BarChart3 },
  ];

  const mobilePrimaryItems: Array<{
    id: NavTab;
    labelKey: TranslationKey;
    icon: typeof Layers;
  }> = [
    { id: "dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
    { id: "decks", labelKey: "nav.decks", icon: Layers },
    { id: "reader", labelKey: "nav.reader", icon: BookOpenText },
    { id: "dictionary", labelKey: "nav.dictionary", icon: BookA },
  ];

  const mobileMoreItems: Array<{
    id: NavTab;
    labelKey: TranslationKey;
    icon: typeof Layers;
  }> = [
    { id: "games", labelKey: "nav.games", icon: Gamepad2 },
    { id: "analytics", labelKey: "nav.analytics", icon: BarChart3 },
    { id: "settings", labelKey: "nav.settings", icon: Settings },
  ];

  const isMoreActive = $derived(
    activeTab === "games" || activeTab === "analytics" || activeTab === "settings",
  );
</script>

<!-- Desktop Sidebar -->
<aside
  class="hidden h-full shrink-0 flex-col justify-between border-r border-line bg-surface select-none transition-all duration-200 md:flex {collapsed
    ? 'w-16 p-2.5'
    : 'w-56 p-3.5'}"
>
  <div class="space-y-5">
    <!-- Brand + Collapse Toggle -->
    <div
      class="flex items-center pt-1 {collapsed ? 'flex-col gap-2' : 'justify-between gap-2 px-1.5'}"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <img
          src="/logo.png"
          alt="V-Learning"
          class="h-8 w-8 shrink-0 rounded-xl shadow-sm"
        />
        {#if !collapsed}
          <div class="min-w-0">
            <h1 class="truncate text-sm font-bold tracking-tight text-ink">{t("app.name")}</h1>
            <p class="truncate text-[10px] text-muted">{t("app.tagline")}</p>
          </div>
        {/if}
      </div>

      <button
        type="button"
        onclick={toggleCollapsed}
        title={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
        aria-label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
        class="shrink-0 rounded-lg p-1.5 text-muted transition hover:bg-subtle hover:text-ink"
      >
        {#if collapsed}
          <PanelLeftOpen class="h-4 w-4" />
        {:else}
          <PanelLeftClose class="h-4 w-4" />
        {/if}
      </button>
    </div>

    <!-- Workspace Navigation -->
    <div>
      {#if !collapsed}
        <p class="mb-1.5 px-3 text-[10px] font-bold tracking-widest text-subtle-ink uppercase">
          {t("nav.workspace")}
        </p>
      {/if}
      <nav class="space-y-1">
        {#each workspaceItems as item (item.id)}
          {@const Icon = item.icon}
          {@const active = activeTab === item.id}
          <button
            type="button"
            onclick={() => onSelectTab(item.id)}
            title={collapsed ? `${t(item.labelKey)} (Ctrl+${item.shortcut})` : undefined}
            class="flex w-full items-center rounded-xl py-2 text-xs font-medium transition {collapsed
              ? 'justify-center px-0'
              : 'justify-between px-3'} {active
              ? 'bg-primary-soft font-semibold text-primary'
              : 'text-muted hover:bg-subtle hover:text-ink'}"
          >
            <span class="flex items-center gap-2.5">
              <Icon class="h-4 w-4 shrink-0" />
              {#if !collapsed}
                <span>{t(item.labelKey)}</span>
              {/if}
            </span>
            {#if !collapsed}
              <kbd
                class="rounded px-1.5 py-0.5 font-mono text-[10px] {active
                  ? 'bg-primary/15 text-primary'
                  : 'bg-subtle text-subtle-ink'}"
              >
                ^{item.shortcut}
              </kbd>
            {/if}
          </button>
        {/each}
      </nav>
    </div>
  </div>

  <!-- System & Quick Lookup Hint -->
  <div class="space-y-2.5 border-t border-line pt-3">
    {#if !collapsed}
      <p class="px-3 text-[10px] font-bold tracking-widest text-subtle-ink uppercase">
        {t("nav.system")}
      </p>
    {/if}

    <button
      type="button"
      onclick={() => onSelectTab("settings")}
      title={collapsed ? `${t("nav.settings")} (Ctrl+7)` : undefined}
      class="flex w-full items-center rounded-xl py-2 text-xs font-medium transition {collapsed
        ? 'justify-center px-0'
        : 'justify-between px-3'} {activeTab === 'settings'
        ? 'bg-primary-soft font-semibold text-primary'
        : 'text-muted hover:bg-subtle hover:text-ink'}"
    >
      <span class="flex items-center gap-2.5">
        <Settings class="h-4 w-4 shrink-0" />
        {#if !collapsed}
          <span>{t("nav.settings")}</span>
        {/if}
      </span>
      {#if !collapsed}
        <kbd
          class="rounded px-1.5 py-0.5 font-mono text-[10px] {activeTab === 'settings'
            ? 'bg-primary/15 text-primary'
            : 'bg-subtle text-subtle-ink'}"
        >
          ^7
        </kbd>
      {/if}
    </button>

    {#if !collapsed}
      <div class="rounded-xl border border-line-subtle bg-subtle px-3 py-2 text-[11px] text-muted">
        <span class="block font-medium text-ink">{t("nav.quickLookupHint")}</span>
        <kbd
          class="mt-1 inline-block rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted"
        >
          Ctrl+Shift+D
        </kbd>
      </div>
    {/if}
  </div>
</aside>

<!-- Mobile More Sheet -->
{#if showMobileMore}
  <div
    class="fixed right-2 bottom-16 z-50 w-52 space-y-1 rounded-2xl border border-line bg-elevated p-2 shadow-popover backdrop-blur-md md:hidden"
  >
    {#each mobileMoreItems as item (item.id)}
      {@const Icon = item.icon}
      {@const active = activeTab === item.id}
      <button
        type="button"
        onclick={() => {
          showMobileMore = false;
          onSelectTab(item.id);
        }}
        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition {active
          ? 'bg-primary-soft text-primary'
          : 'text-ink hover:bg-subtle'}"
      >
        <Icon class="h-4 w-4 {active ? 'text-primary' : 'text-muted'}" />
        {t(item.labelKey)}
      </button>
    {/each}
  </div>
{/if}

<!-- Mobile Bottom Dock -->
<nav
  class="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-surface/95 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
>
  {#each mobilePrimaryItems as item (item.id)}
    {@const Icon = item.icon}
    {@const active = activeTab === item.id}
    <button
      type="button"
      onclick={() => {
        showMobileMore = false;
        onSelectTab(item.id);
      }}
      class="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition {active
        ? 'text-primary'
        : 'text-muted hover:text-ink'}"
    >
      <Icon class="h-4 w-4" />
      <span class="truncate">{t(item.labelKey)}</span>
    </button>
  {/each}
  <button
    type="button"
    onclick={() => (showMobileMore = !showMobileMore)}
    class="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition {showMobileMore ||
    isMoreActive
      ? 'text-primary'
      : 'text-muted hover:text-ink'}"
  >
    <MoreHorizontal class="h-4 w-4" />
    <span class="truncate">{t("nav.more")}</span>
  </button>
</nav>
