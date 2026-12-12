---
name: feature-architecture
description: Where code and data go in Arctic Typhoon. Covers the feature folder layout, which store or structure owns each kind of data (game store, GameWorld, UI store, refs), how features talk to each other (direct calls vs events) and where shared mechanics live. Use when creating a feature, adding state, wiring features together, or unsure where something belongs.
---

# Feature architecture

Folder map, runtime and decision log: `docs/ARCHITECTURE.md`. Features and their public APIs: `docs/FEATURES.md`.

## Feature layout

- Each gameplay domain gets `src/game/features/<feature>/`.
- `index.ts` is its public simulation API. Simulation logic is plain `*.ts` with `*.test.ts` beside it.
- Rendering components go in `render/`, interface components in `ui/`. They are not exported from `index.ts`; `src/game/root/` imports them directly, so the simulation API stays free of React.
- Mechanics used by several features are built once: generic ones in `src/game/core/`, others in one owning feature.

## Who owns which data

| Data                                                     | Lives in                                                                                             |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Discrete gameplay state (resources, buildings, upgrades) | One `zustand/vanilla` **game store**, one slice per feature, written only by that feature's commands |
| Per-frame data (positions, progress, timers)             | Mutable data owned by the simulation (`GameWorld`)                                                   |
| UI-only state (open panel, tab)                          | UI store                                                                                             |
| Three.js objects                                         | Rendering components and refs                                                                        |

Shared state types (`GameState`, `GameWorld`, `GameEvents`) live in `src/game/state/` to avoid import cycles. Subscribe to narrow selectors only.

## Talking between features

- Direct typed calls by default.
- Typed events only when the sender shouldn't know who reacts (effects, sounds). Never chain events; a multi-step flow is one explicit function.

## Things that change with the map level

Anything drawn differently per map level (a building, a plot, a plate, scenery, a worker at it) must take part in the map transition when the map grows: old pieces squash away fast, new ones spring up just after, nothing new on top of something old, and the ground never bare for long. Use terrain's `moveWithMap` / `moveWithMarket` / `moveInPlace` with `core/render/motion/SquashGroup` (or `pose.size` for characters). How-to and rules: `docs/FEATURES.md`, terrain, "Map transition".
