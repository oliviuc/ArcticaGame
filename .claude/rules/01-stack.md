# Stack (don't swap without approval)

- **TypeScript** (strict), **Next.js 16** (App Router, Tailwind 4, React Compiler). Read `node_modules/next/dist/docs/` before using Next APIs; this version differs from older docs.
- **Three.js** via **React Three Fiber** + **drei**, WebGL 2 renderer. `@react-three/postprocessing` for optional effects.
- **zustand**: game store and UI state. **@use-gesture/react**: touch gestures.
- **Prettier + ESLint**.

## Engine libraries: approved, wired in only when needed

| Library           | Use when                                      | Not for                                    |
| ----------------- | --------------------------------------------- | ------------------------------------------ |
| bitECS            | Hundreds+ similar entities updated every step | A few entities, economy state              |
| Rapier            | Real collisions/rigid bodies matter           | Grid/path movement, area checks            |
| Recast Navigation | Pathing around obstacles on free-form terrain | Grid maps (use a grid A* library)          |
| three-mesh-bvh    | Raycasts against detailed meshes              | Picking a few objects (R3F pointer events) |

- Put each behind a small wrapper in `src/game/core/` with plain-data inputs/outputs, so simulation code doesn't import Three.js.
- Gameplay physics uses raw Rapier stepped by the game loop. `@react-three/rapier` is only for cosmetic physics.
- Build navmeshes and BVHs once at load, never per frame. WASM libraries load client-side only.

**Planned** (install when first needed): Vitest (tests), zod (save validation), an IndexedDB wrapper (saves).
