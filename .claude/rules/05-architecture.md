# Architecture

```
src/app/            Next shell only (layout, page, globals.css). No game logic.
src/game/Game.tsx   <Canvas> + lights + physics + postprocessing + HUD (not created yet)
src/game/scene/     R3F components: World, Player, CameraRig, enemies, etc.
src/game/ecs/       bitECS world, components, systems, game loop
src/game/nav/       Recast navmesh build and path queries
src/game/physics/   Rapier helpers (entity-to-body map, collision events)
src/game/input/     Input helpers
src/game/state/     zustand store + mutable per-frame `input` / `playerPos`
src/game/ui/        DOM HUD overlay (Tailwind): Hud, Joystick, menus
public/             Static assets (models/, textures/, audio/)
```

- Canvas code is **client-only**. Load it through a client wrapper (`dynamic(..., { ssr: false })`) (`dynamic(..., { ssr: false })`).
- **Per-frame data (input, positions) goes in plain mutable objects/refs, not React state.** React state/zustand is for things the UI renders (score, phase, health) and should change rarely.
- Game logic reads from refs in `useFrame` and uses delta time for everything.
- Keep the HUD in the DOM over the canvas, not in 3D, unless it is diegetic.
