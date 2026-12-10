# Architecture

Rules for this structure are in `.claude/rules/03-architecture.md`. This file describes the map and what currently exists.

## Current state

Level 1 (Fishing Business) is playable: simulation, rendering, HUD, sound and saving. Features and their APIs are listed in `docs/FEATURES.md`.

## Layout

```
src/
  app/                      Next.js shell: layout, page (mounts GameMount), globals.css
  game/
    root/                   Composition. createGame.ts registers systems in order;
                            GameMount (next/dynamic, ssr: false) → Game → GameCanvas + Hud
                            + GameMenu. Also the runtime (loop + autosave), save storage,
                            sounds, inventory anchors for effects and the dev debug handle.
    state/                  Shared types: GameState (store slices), GameWorld (per-step
                            data), GameEvents, Game. Kept outside features to avoid cycles.
    core/                   Generic code with no gameplay knowledge
      loop/                 Fixed-timestep scheduler
      events/               Typed event bus
      random/               Seeded RNG
      movement/             Mover (interpolatable position) and route following
      math/                 2D points and distance checks
      render/               Shared R3F pieces: model loading, Prop/PropInstances,
                            AnimatedCharacter, UnitStack/ResourceStack, WorldLabel,
                            GroundPad, cash bundle geometry and colours (cashVisuals)
      ui/                   Shared DOM pieces: CashIcon (the currency icon)
      audio/                Howler wrapper (throttle, voice caps, pitch jitter and
                            streaks, mute)
      i18n/                 i18next setup: languages, detection, number formatting
    content/                Typed game data: map, balance, buildings, workers, purchases, ...
      locales/              Display text per language (en is the reference shape)
    features/<feature>/
      index.ts              Public simulation API
      *.ts                  Simulation logic (pure TS) + *.test.ts
      render/               R3F components for this feature
      ui/                   DOM HUD pieces for this feature
e2e/                        Playwright browser tests (npm run test:e2e)
scripts/build-assets.mjs    Converts assets-src/ into optimised GLBs in public/models/
assets-src/                 Original downloads (licences included); never shipped
public/models, public/audio Optimised assets that ship
```

`render/` and `ui/` components are imported directly by `src/game/root/` (they are not part of a feature's `index.ts`), so the simulation API stays free of React.

## Dependency direction

```
app ──► game/root ──► features/* ──► core, content, state (types)
                         │
                         └─► other features' index.ts only (acyclic, see FEATURES.md)
core, content ──► (nothing in features)
simulation files ──► never React / Three.js / Next.js / DOM
```

## Runtime

- One `useFrame` (priority −1) calls `runtime.frame(delta)`, which runs the fixed-step loop (20 steps/s, delta clamped to 0.25 s, at most 5 steps per frame) and publishes `clock.alpha` for interpolation. Renderers read simulation data in their own `useFrame` and write to refs; React state is only used for HUD values via narrow zustand selectors.
- When the page is hidden or the menu is open the canvas switches to `frameloop="never"`, which also pauses the simulation; hiding the page also saves.
- Effects and sounds subscribe to `GameEvents`; gameplay never depends on them.

## Decision log

| Decision                                                                                               | Why                                                                                                                      |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| WebGL 2 renderer, WebGPU later                                                                         | `@react-three/postprocessing` and drei effects need WebGL; WebGPU would mean a TSL migration                             |
| Game state in one `zustand/vanilla` store with per-feature slices                                      | One source of truth that the simulation can use without React, while the UI subscribes with selectors and no sync layer  |
| High-frequency data in mutable simulation-owned structures (`GameWorld`)                               | Per-frame data must not trigger React work or allocate                                                                   |
| Shared state types in `src/game/state/`                                                                | Features reference each other's slices; central types avoid import cycles and empty interface merging                    |
| Gameplay physics with raw Rapier stepped by the scheduler; `@react-three/rapier` only for cosmetics    | Keeps the simulation independent of React and on the fixed timestep                                                      |
| Engine libraries (bitECS, Rapier, Recast, three-mesh-bvh) installed but not wired in                   | Level 1 movement is open ground with box obstacles and fixed routes; none of them is needed yet                          |
| Save/load: versioned JSON in localStorage, validated with zod (`zod/mini`), rebuilt onto a fresh state | See `.claude/rules/13-persistence.md`. Corrupt or newer saves start a new game. `zod/mini`: same schemas, smaller bundle |
| Customers use a fixed pool of 20 slots                                                                 | The spec caps active customers at 20; a pool avoids allocation and React mounts while playing                            |
| Palette textures stay PNG (not KTX2)                                                                   | Kenney models share tiny palette atlases (a few KB); the KTX2/Basis transcoder (~500 KB) would cost more than it saves   |
| Props merged into one meshopt-compressed `props.glb`, one node per id                                  | One request and one decoder pass; instanced copies apply the node transform (it holds the quantization scale)            |
| DOM labels (drei `Html`) for prices, counts and bubbles                                                | Always readable at any zoom and cheap at the current label count (< 50); revisit if counts grow a lot                    |
| Html labels get a fixed `portal` (`useLabelPortal`)                                                    | Otherwise drei mounts each label, then remounts it when R3F connects events: dev errors and labels that never showed     |
| Earnings go to cash piles owned by the economy feature (`economy.cash`), not to the wallet             | One owner for all money makes every move atomic (pile → wallet in one update); any business deposits with `depositCash`  |
| Income (`totalEarned`) counts when money is deposited, not when collected                              | "First sale" and income stats reflect the business, not where the player walks                                           |
| A collection moves what the pile held when it started, even if the player walks on                     | Running through a pile never leaves part of it behind; money arriving meanwhile waits for the next visit                 |
| Cash bundles are a procedural two-box mesh, not a downloaded model                                     | No pack in our Kenney set has paper money; a flat-coloured box with a band matches the low-poly palette style            |
| Piles draw `ceil(amount / $10)` bundles, capped at 32                                                  | The amount is exact state; the drawing stays bounded (one instanced draw call per pile)                                  |
| Display text in i18next catalogs (`content/locales/`), bundled, typed from the English catalog         | Two small languages don't need lazy loading; switching is synchronous, and a missing key is a type error                 |
| The simulation returns ids (e.g. the tutorial step), never text                                        | Keeps gameplay code language-free and testable; the UI translates at the edge                                            |
| Language and sound are device settings in their own localStorage keys, not in the save                 | A restart or a corrupt save never resets them; first visit follows the browser language                                  |
| Restart reloads the page after wiping the save (behind a fading loading screen)                        | A fresh runtime, canvas and listeners with no teardown code to get wrong; models come from the HTTP cache                |
