<script lang="ts">
  import { onDestroy } from "svelte";
  import { DEFAULT_MASCOT_SPECIES, pickTapAction } from "./engine";
  import { getMascotSpecies } from "./registry";
  import type { MascotAction, MascotMood, MascotSpeciesId, MascotStageId } from "./types";

  interface Props {
    species?: MascotSpeciesId;
    mood: MascotMood;
    stage: MascotStageId;
    size?: "sm" | "md" | "lg";
    interactive?: boolean;
    onclick?: () => void;
    ariaLabel?: string;
  }

  let {
    species = DEFAULT_MASCOT_SPECIES,
    mood,
    stage,
    size = "md",
    interactive = true,
    onclick,
    ariaLabel = "V-Learning study mascot",
  }: Props = $props();

  let activeAction = $state<MascotAction>("idle");
  let tapStep = $state(0);
  let actionTimer: ReturnType<typeof setTimeout> | null = null;

  const sizeClass = $derived(
    size === "sm" ? "h-12 w-12" : size === "lg" ? "h-24 w-24" : "h-18 w-18 sm:h-20 sm:w-20",
  );

  const Sprite = $derived(getMascotSpecies(species).component);

  function handleTap() {
    if (!interactive) return;
    if (actionTimer) clearTimeout(actionTimer);
    const nextAction = pickTapAction(mood, stage, tapStep);
    tapStep += 1;
    activeAction = "idle";
    requestAnimationFrame(() => {
      activeAction = nextAction;
      actionTimer = setTimeout(() => {
        activeAction = "idle";
        actionTimer = null;
      }, 650);
    });
    onclick?.();
  }

  onDestroy(() => {
    if (actionTimer) clearTimeout(actionTimer);
  });
</script>

{#if interactive}
  <button
    type="button"
    onclick={handleTap}
    aria-label={ariaLabel}
    class="group relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-2xl p-1 transition hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary {sizeClass}"
  >
    <Sprite {mood} {stage} action={activeAction} />
  </button>
{:else}
  <div class="inline-flex shrink-0 items-center justify-center {sizeClass}" aria-label={ariaLabel}>
    <Sprite {mood} {stage} action={activeAction} />
  </div>
{/if}
