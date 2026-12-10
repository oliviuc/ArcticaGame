# Stack (don't swap without approval)

- **TypeScript** (strict), **Next.js 16** (App Router, Tailwind 4, React Compiler). Read `node_modules/next/dist/docs/` before using Next APIs; this version differs from older docs.
- **Three.js** via **React Three Fiber** + **drei**, WebGL 2 renderer. `@react-three/postprocessing` for optional effects.
- **zustand**: game store and UI state. **@use-gesture/react**: touch gestures.
- **howler**: sound effects (wrapped in `src/game/core/audio/`). **zod** (`zod/mini`): validating untrusted data such as saves.
- **i18next** + **react-i18next**: all display text, set up in `src/game/core/i18n/` (English and Russian).
- **Prettier + ESLint**. **Vitest** for unit tests, **Playwright** for browser tests (`e2e/`).
- **gltf-transform** + **meshoptimizer** (dev only): the asset pipeline in `scripts/build-assets.mjs`.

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
