<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { appearance, applyAppearance } from "$lib/features/appearance/appearance.svelte";
  import {
    flushPendingAutoBackup,
    runStartupGoogleDriveSync,
  } from "$lib/features/sync/autoBackup.svelte";
  import ToastHost from "$lib/shared/components/ToastHost.svelte";
  import { i18nState } from "$lib/shared/i18n/i18n.svelte";

  let { children } = $props();

  $effect(() => {
    applyAppearance(appearance);
  });

  $effect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = i18nState.locale;
    }
  });

  onMount(() => {
    void runStartupGoogleDriveSync();
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        flushPendingAutoBackup();
      }
    };
    const onPageHide = () => flushPendingAutoBackup();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  });
</script>

<div class="min-h-screen bg-canvas text-ink selection:bg-primary/20">
  {@render children()}
  <ToastHost />
</div>
