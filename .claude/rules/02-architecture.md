# Architecture invariants

Folder map and decision log: `docs/ARCHITECTURE.md`. Where new code and data go: `feature-architecture` skill.

## Layers

- **Simulation** (gameplay rules and state) is pure TypeScript: it never imports React, Three.js, Next.js or the DOM.
- **Rendering** (R3F) only draws simulation state; it never decides gameplay. **Interface** (DOM HUD) reads through narrow Zustand selectors and acts only through feature commands. `src/app/` is routing and the mount point only.
- Dependencies go one way: app → game root → features → core and content. No circular imports.

## Features

- Other code imports a feature only through its `index.ts`. Only `src/game/root/` mounts `render/` and `ui/` components.
- A feature never changes another feature's state; it calls that feature's API.
- No empty folders, stubs or abstraction layers for hypothetical needs. No backend services or extra apps without approval.

## State

- Discrete gameplay state lives in the one `zustand/vanilla` game store; each slice is written only by its feature's commands. The UI never writes gameplay state directly.
- Gameplay state is JSON-serializable: no Three.js objects, classes or functions. Derive values with selectors instead of storing them.
- Never set store or React state per frame; continuous visuals use `useFrame` + refs.

## Simulation

- One scheduler (`src/game/core/loop/`) drives all gameplay: no `setInterval`/`setTimeout` or per-entity loops.
- No `Math.random` in the simulation; use the seeded RNG.
- Hot paths (`useFrame`, simulation steps) don't allocate.
- Economy transactions are atomic: validate everything, then apply all changes, or apply none and return a typed failure. Inventories never go negative or over capacity; all transfers go through one function.
- Gameplay never waits on animations.

## Content

- Balance numbers live in `src/game/content/`, never as literals in system code. Code refers to content by stable string ids, never display names.
- Display text lives only in the locale catalogs (`src/game/content/locales/`), in every language. The simulation never produces text; it returns ids.
