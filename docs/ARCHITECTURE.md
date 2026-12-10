# Architecture

Rules for this structure are in `.claude/rules/03-architecture.md`. This file describes the map and what currently exists.

## Current state

Only the Next.js shell exists: `src/app/` renders an empty 600px game column. No game code yet.

## Target layout

Folders are created when their first real code lands, not before.

```
src/
  app/                      Next.js shell: layout, page, globals.css. No game logic.
  game/
    root/                   Composition: creates the game, registers systems in order,
                            mounts the Canvas and HUD (client-only, ssr: false)
    core/                   Generic systems with no gameplay knowledge
      loop/                 Fixed-timestep scheduler
      input/                Pointer-event input abstraction (touch + mouse)
      events/               Typed domain events
      random/               Seeded RNG
                            (+ ecs/, physics/, navigation/, spatial/ when introduced)
    content/                Typed game data: resources.ts, buildings.ts, ..., balance.ts
    features/<feature>/
      index.ts              Public simulation API (the only file others import)
      *.ts                  Simulation logic (pure TS) + *.test.ts
      render/               R3F components and visual config for this feature
      ui/                   DOM HUD/panels for this feature
```

## Dependency direction

```
app ──► game/root ──► features/* ──► core, content
                         │
                         └─► other features' index.ts only
core, content ──► (nothing in features)
simulation files ──► never React / Three.js / Next.js / DOM
```

## Decision log

| Decision                                                                                            | Why                                                                                                                     |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| WebGL 2 renderer, WebGPU later                                                                      | `@react-three/postprocessing` and drei effects need WebGL; WebGPU would mean a TSL migration                            |
| Game state in one `zustand/vanilla` store with per-feature slices                                   | One source of truth that the simulation can use without React, while the UI subscribes with selectors and no sync layer |
| High-frequency data in mutable simulation-owned structures                                          | Per-frame data must not trigger React work or allocate                                                                  |
| Gameplay physics with raw Rapier stepped by the scheduler; `@react-three/rapier` only for cosmetics | Keeps the simulation independent of React and on the fixed timestep                                                     |
| Engine libraries (bitECS, Rapier, Recast, three-mesh-bvh) installed but not wired in                | Introduced when a feature needs them                                                                                    |
| No save/load yet                                                                                    | Not needed currently. When it is, add a persistence rule (versioned save format, validation, migrations) first          |
