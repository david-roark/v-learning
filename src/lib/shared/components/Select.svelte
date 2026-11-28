<script lang="ts">
  import { Check, ChevronDown } from "@lucide/svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";

  export interface SelectOption {
    value: string;
    label: string;
  }

  interface Props {
    options: SelectOption[];
    value: string;
    placeholder?: string;
    prefix?: string;
    direction?: "down" | "up";
    class?: string;
  }

  let {
    options,
    value = $bindable(""),
    placeholder,
    prefix = "",
    direction = "down",
    class: className = "",
  }: Props = $props();

  let open = $state(false);
  let containerEl = $state<HTMLDivElement | null>(null);

  const effectivePlaceholder = $derived(placeholder ?? t("common.selectPlaceholder"));
  const selectedLabel = $derived(
    options.find((o) => o.value === value)?.label ?? effectivePlaceholder,
  );

  function choose(val: string) {
    value = val;
    open = false;
  }

  function handleWindowClick(e: MouseEvent) {
    if (open && containerEl && !containerEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (open && e.key === "Escape") {
      open = false;
    }
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<div bind:this={containerEl} class="relative {className}">
  <button
    type="button"
    aria-haspopup="listbox"
    aria-expanded={open}
    onclick={() => (open = !open)}
    class="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink shadow-xs transition hover:border-primary/50 focus:border-primary focus:outline-none"
  >
    <span class="truncate">
      {#if prefix}
        <span class="text-muted">{prefix}</span>
      {/if}
      {selectedLabel}
    </span>
    <ChevronDown class="h-3.5 w-3.5 shrink-0 text-muted transition {open ? 'rotate-180' : ''}" />
  </button>

  {#if open}
    <div
      role="listbox"
      class="absolute right-0 z-50 max-h-56 w-full min-w-[180px] overflow-y-auto rounded-xl border border-line bg-elevated p-1 shadow-popover {direction ===
      'up'
        ? 'bottom-full mb-1.5'
        : 'mt-1.5'}"
    >
      {#each options as opt (opt.value)}
        {@const active = opt.value === value}
        <button
          type="button"
          role="option"
          aria-selected={active}
          onclick={() => choose(opt.value)}
          class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition {active
            ? 'bg-primary-soft font-semibold text-primary'
            : 'text-ink hover:bg-subtle'}"
        >
          <span class="truncate">{opt.label}</span>
          {#if active}
            <Check class="h-3.5 w-3.5 shrink-0 text-primary" />
          {/if}
        </button>
      {:else}
        <div class="px-2.5 py-2 text-xs text-muted">{t("common.noOptions")}</div>
      {/each}
    </div>
  {/if}
</div>
