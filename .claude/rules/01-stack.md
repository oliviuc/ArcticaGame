# Stack

Don't replace or remove any of these without approval. Adding a library for a new need is fine: use the `adding-libraries` skill.

- **TypeScript** (strict), **Next.js 16** (App Router, Tailwind 4, React Compiler). Read `node_modules/next/dist/docs/` before using Next APIs; this version differs from older docs.
- **Three.js** via **React Three Fiber** + **drei**, WebGL 2 renderer. `@react-three/postprocessing` for optional effects.
- **zustand**: game store and UI state. **@use-gesture/react**: touch gestures.
- **howler**: sound effects (wrapped in `src/game/core/audio/`). **zod** (`zod/mini`): validating untrusted data such as saves.
- **i18next** + **react-i18next**: all display text, set up in `src/game/core/i18n/` (English and Russian).
- **Prettier + ESLint**. **Vitest** for unit tests, **Playwright** for browser tests (`e2e/`).
- **gltf-transform** + **meshoptimizer** (dev only): the asset pipeline in `scripts/build-assets.mjs`.
- Approved engine libraries, wired in only when needed: **bitECS**, **Rapier**, **Recast Navigation**, **three-mesh-bvh**.

**Library-first:** physics, collision, animation, pathfinding, particles, audio, tweening, input, validation, storage and asset loading come from established libraries. Hand-write only glue and game-specific logic.
