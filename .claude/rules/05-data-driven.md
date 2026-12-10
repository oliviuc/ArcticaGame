# Data-driven content

- Buildings, workers, animals, resources, items, recipes and upgrades are **typed data** in `src/game/content/`, one file per kind.
- Each entry has a **stable string id** (`"fish_hut"`). Code and saves use ids, never display names. Changing a shipped id needs a save migration.
- Balance numbers (prices, rates, capacities, speeds, durations, requirements) live in content data, never as literals in system code.
- Visual settings (models, scales, colours) live in the feature's `render/` folder, keyed by the same ids.
- Adding content with existing behaviour should be just a new data entry.

```ts
export const BUILDINGS = {
    fish_hut: { name: "Fish Hut", cost: { coins: 50 }, workers: 1 },
} as const satisfies Record<string, BuildingDef>;
export type BuildingId = keyof typeof BUILDINGS;
```
