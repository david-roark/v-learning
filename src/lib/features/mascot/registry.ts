import type { Component } from "svelte";
import type { TranslationKey } from "$lib/shared/i18n/locales/vi";
import { normalizeMascotSpecies } from "./engine";
import CatSprite from "./species/CatSprite.svelte";
import DuckSprite from "./species/DuckSprite.svelte";
import OwlSprite from "./species/OwlSprite.svelte";
import SproutSprite from "./species/SproutSprite.svelte";
import type { MascotSpeciesId, MascotSpriteProps } from "./types";

export interface MascotSpeciesEntry {
  id: MascotSpeciesId;
  labelKey: TranslationKey;
  component: Component<MascotSpriteProps>;
}

export const MASCOT_SPECIES: readonly MascotSpeciesEntry[] = [
  {
    id: "duck",
    labelKey: "mascot.species.duck",
    component: DuckSprite,
  },
  {
    id: "cat",
    labelKey: "mascot.species.cat",
    component: CatSprite,
  },
  {
    id: "owl",
    labelKey: "mascot.species.owl",
    component: OwlSprite,
  },
  {
    id: "sprout",
    labelKey: "mascot.species.sprout",
    component: SproutSprite,
  },
];

const SPECIES_MAP = new Map<MascotSpeciesId, MascotSpeciesEntry>(
  MASCOT_SPECIES.map((entry) => [entry.id, entry]),
);

export { normalizeMascotSpecies };

export function getMascotSpecies(id: MascotSpeciesId): MascotSpeciesEntry {
  return SPECIES_MAP.get(id) ?? MASCOT_SPECIES[0];
}
