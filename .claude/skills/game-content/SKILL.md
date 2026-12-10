---
name: game-content
description: How game content is defined in Arctic Typhoon. Covers the typed data in src/game/content/ (buildings, workers, resources, purchases, balance, …), stable ids, visual settings keyed by id, and display text in the locale catalogs. Use when adding or changing content entries, balance numbers, or any display text.
---

# Game content

- Buildings, workers, animals, resources, items, recipes and upgrades are **typed data** in `src/game/content/`, one file per kind. `content.test.ts` checks content integrity.
- Each entry has a **stable string id** (`"fish_hut"`). Code uses ids, never display names.
- Balance numbers (prices, rates, capacities, speeds, durations, requirements) live in content data, never as literals in system code.
- Visual settings (models, scales, colours) live in the feature's `render/` folder, keyed by the same ids.
- Display text lives only in the locale catalogs (`src/game/content/locales/`, one file per language; `en.ts` is the reference shape), keyed by the same ids; content entries have no display names. The simulation never produces text: it returns ids, and the UI translates them.
- Adding content with existing behaviour should be just a new data entry (plus its text in every catalog).

```ts
export const BUILDINGS = {
    fish_hut: { cost: { coins: 50 }, workers: 1 },
} as const satisfies Record<string, BuildingDef>;
export type BuildingId = keyof typeof BUILDINGS;
```
