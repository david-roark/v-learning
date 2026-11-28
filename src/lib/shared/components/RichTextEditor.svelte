<script lang="ts">
  import { Bold, Eraser, Highlighter, Italic, Palette, Underline } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { sanitizeRichHtml } from "$lib/shared/richText";

  interface Props {
    value: string;
    placeholder?: string;
    id?: string;
    compact?: boolean;
    class?: string;
  }

  let {
    value = $bindable(""),
    placeholder = "",
    id,
    compact = false,
    class: className = "",
  }: Props = $props();

  let editorEl = $state<HTMLDivElement | null>(null);
  let showHighlight = $state(false);
  let showTextColor = $state(false);
  let toolbarEl = $state<HTMLDivElement | null>(null);

  const HIGHLIGHT_SWATCHES = [
    { label: "Clear", value: "transparent", dot: "bg-surface border border-line" },
    { label: "Yellow", value: "rgba(250, 204, 21, 0.36)", dot: "bg-amber-300" },
    { label: "Teal", value: "rgba(23, 138, 118, 0.26)", dot: "bg-emerald-400" },
    { label: "Coral", value: "rgba(209, 77, 65, 0.24)", dot: "bg-rose-400" },
    { label: "Violet", value: "rgba(109, 71, 217, 0.24)", dot: "bg-violet-400" },
  ];

  const TEXT_SWATCHES = [
    { label: "Default", value: "inherit", dot: "bg-ink" },
    { label: "Primary", value: "#4f5fe8", dot: "bg-primary" },
    { label: "Teal", value: "#178a76", dot: "bg-teal" },
    { label: "Amber", value: "#b87a14", dot: "bg-amber" },
    { label: "Coral", value: "#d14d41", dot: "bg-coral" },
  ];

  $effect(() => {
    if (!editorEl) return;
    const sanitized = sanitizeRichHtml(value);
    if (editorEl.innerHTML !== sanitized && document.activeElement !== editorEl) {
      // eslint-disable-next-line svelte/no-dom-manipulating -- contenteditable requires direct innerHTML sync when unfocused to preserve caret
      editorEl.innerHTML = sanitized;
    }
  });

  function syncFromDom() {
    if (!editorEl) return;
    value = sanitizeRichHtml(editorEl.innerHTML);
  }

  function execCmd(command: string, val?: string) {
    if (!editorEl) return;
    editorEl.focus();
    document.execCommand(command, false, val);
    syncFromDom();
  }

  function applyHighlight(color: string) {
    showHighlight = false;
    execCmd("hiliteColor", color);
  }

  function applyTextColor(color: string) {
    showTextColor = false;
    if (color === "inherit") {
      execCmd("removeFormat");
    } else {
      execCmd("foreColor", color);
    }
  }

  function handlePaste(e: ClipboardEvent) {
    e.preventDefault();
    const html = e.clipboardData?.getData("text/html") ?? "";
    const text = e.clipboardData?.getData("text/plain") ?? "";
    const clean = html ? sanitizeRichHtml(html) : "";
    if (clean) {
      document.execCommand("insertHTML", false, clean);
    } else if (text) {
      document.execCommand("insertText", false, text);
    }
    syncFromDom();
  }

  function handleWindowPointerDown(e: PointerEvent) {
    if (!toolbarEl) return;
    if (!toolbarEl.contains(e.target as Node)) {
      showHighlight = false;
      showTextColor = false;
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pointerdown", handleWindowPointerDown);
  }

  onDestroy(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("pointerdown", handleWindowPointerDown);
    }
  });
</script>

<div
  class="overflow-hidden rounded-xl border border-line bg-surface shadow-xs focus-within:border-primary {className}"
>
  <div
    bind:this={toolbarEl}
    class="relative flex flex-wrap items-center gap-1 border-b border-line-subtle bg-subtle/70 {compact
      ? 'px-2 py-1'
      : 'px-3 py-1.5'}"
  >
    <button
      type="button"
      onmousedown={(e) => {
        e.preventDefault();
        execCmd("bold");
      }}
      title="Bold (Ctrl+B)"
      class="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink"
    >
      <Bold class="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      onmousedown={(e) => {
        e.preventDefault();
        execCmd("italic");
      }}
      title="Italic (Ctrl+I)"
      class="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink"
    >
      <Italic class="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      onmousedown={(e) => {
        e.preventDefault();
        execCmd("underline");
      }}
      title="Underline (Ctrl+U)"
      class="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink"
    >
      <Underline class="h-3.5 w-3.5" />
    </button>

    <span class="mx-0.5 h-4 w-px bg-line"></span>

    <div class="relative">
      <button
        type="button"
        onmousedown={(e) => {
          e.preventDefault();
          showTextColor = false;
          showHighlight = !showHighlight;
        }}
        title="Highlight"
        class="inline-flex items-center gap-1 rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink {showHighlight
          ? 'bg-surface text-primary'
          : ''}"
      >
        <Highlighter class="h-3.5 w-3.5" />
      </button>
      {#if showHighlight}
        <div
          class="absolute top-full left-0 z-30 mt-1 flex items-center gap-1.5 rounded-xl border border-line bg-elevated p-1.5 shadow-popover"
        >
          {#each HIGHLIGHT_SWATCHES as sw (sw.label)}
            <button
              type="button"
              title={sw.label}
              onmousedown={(e) => {
                e.preventDefault();
                applyHighlight(sw.value);
              }}
              class="h-5 w-5 rounded-full transition hover:scale-110 {sw.dot}"
            ></button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="relative">
      <button
        type="button"
        onmousedown={(e) => {
          e.preventDefault();
          showHighlight = false;
          showTextColor = !showTextColor;
        }}
        title="Text color"
        class="inline-flex items-center gap-1 rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink {showTextColor
          ? 'bg-surface text-primary'
          : ''}"
      >
        <Palette class="h-3.5 w-3.5" />
      </button>
      {#if showTextColor}
        <div
          class="absolute top-full left-0 z-30 mt-1 flex items-center gap-1.5 rounded-xl border border-line bg-elevated p-1.5 shadow-popover"
        >
          {#each TEXT_SWATCHES as sw (sw.label)}
            <button
              type="button"
              title={sw.label}
              onmousedown={(e) => {
                e.preventDefault();
                applyTextColor(sw.value);
              }}
              class="h-5 w-5 rounded-full transition hover:scale-110 {sw.dot}"
            ></button>
          {/each}
        </div>
      {/if}
    </div>

    <button
      type="button"
      onmousedown={(e) => {
        e.preventDefault();
        execCmd("removeFormat");
      }}
      title="Clear format"
      class="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-ink"
    >
      <Eraser class="h-3.5 w-3.5" />
    </button>
  </div>

  <div
    {id}
    bind:this={editorEl}
    contenteditable="true"
    role="textbox"
    aria-multiline="true"
    data-placeholder={placeholder}
    oninput={syncFromDom}
    onpaste={handlePaste}
    class="rich-editor-body w-full overflow-y-auto bg-surface text-ink outline-none {compact
      ? 'min-h-[68px] px-3 py-2 text-sm'
      : 'min-h-[260px] p-5 text-sm leading-relaxed'}"
  ></div>
</div>
