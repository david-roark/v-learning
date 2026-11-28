<script lang="ts">
  import { X } from "@lucide/svelte";
  import { appearance } from "$lib/features/appearance/appearance.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { toast } from "$lib/shared/toast.svelte";
  import type { DeckWithStats } from "$lib/shared/types";
  import { decksApi } from "../api";

  interface Props {
    open: boolean;
    editDeck?: DeckWithStats | null;
    onClose: () => void;
    onCreated: () => void;
  }

  let { open, editDeck = null, onClose, onCreated }: Props = $props();

  let name = $state("");
  let description = $state("");
  let newCardsPerDay = $state(appearance.defaultNewCardsPerDay);
  let desiredRetention = $state(appearance.defaultDesiredRetention);
  let saving = $state(false);

  $effect(() => {
    if (open && editDeck) {
      name = editDeck.name;
      description = editDeck.description ?? "";
      newCardsPerDay = editDeck.newCardsPerDay;
      desiredRetention = Math.round(editDeck.desiredRetention * 100);
    } else if (open) {
      name = "";
      description = "";
      newCardsPerDay = appearance.defaultNewCardsPerDay;
      desiredRetention = appearance.defaultDesiredRetention;
    }
  });

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(t("import.needDeckName"));
      return;
    }

    saving = true;
    try {
      if (editDeck) {
        await decksApi.update({
          id: editDeck.id,
          name: name.trim(),
          description: description.trim() || undefined,
          newCardsPerDay,
          desiredRetention: desiredRetention / 100,
        });
        toast.success(t("decks.updatedToast"));
      } else {
        await decksApi.create({
          name: name.trim(),
          description: description.trim() || undefined,
          newCardsPerDay,
          desiredRetention: desiredRetention / 100,
        });
        toast.success(t("decks.createBtn"));
      }
      name = "";
      description = "";
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      saving = false;
    }
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      role="dialog"
      aria-modal="true"
      class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-popover"
    >
      <div class="mb-5 flex items-center justify-between">
        <h2 class="text-lg font-bold text-ink">
          {editDeck ? t("decks.editTitle") : t("decks.createTitle")}
        </h2>
        <button
          type="button"
          onclick={onClose}
          class="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <form onsubmit={handleSubmit} class="space-y-4">
        <div>
          <label class="mb-1.5 block text-xs font-semibold text-ink" for="deck-name">
            {t("decks.nameLabel")}
          </label>
          <input
            id="deck-name"
            type="text"
            bind:value={name}
            placeholder={t("decks.namePlaceholder")}
            class="w-full rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-semibold text-ink" for="deck-desc">
            {t("decks.descLabel")}
          </label>
          <input
            id="deck-desc"
            type="text"
            bind:value={description}
            placeholder={t("decks.descPlaceholder")}
            class="w-full rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-sm text-ink placeholder-subtle-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="mb-1.5 block text-xs font-semibold text-muted" for="deck-new-limit">
              {t("decks.newPerDay")}
            </label>
            <input
              id="deck-new-limit"
              type="number"
              min="1"
              max="500"
              bind:value={newCardsPerDay}
              class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-semibold text-muted" for="deck-retention">
              {t("decks.desiredRetention")} (%)
            </label>
            <input
              id="deck-retention"
              type="number"
              min="70"
              max="99"
              bind:value={desiredRetention}
              class="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onclick={onClose}
            class="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={saving}
            class="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            {saving
              ? t("common.saving")
              : editDeck
                ? t("decks.saveBtn")
                : t("decks.createBtn")}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
