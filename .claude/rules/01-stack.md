# Stack (do not swap without asking)

## Core engine

| Technology                                 | Purpose                                                     |
| ------------------------------------------ | ----------------------------------------------------------- |
| TypeScript (strict)                        | Main language                                               |
| Three.js                                   | 3D rendering engine                                         |
| WebGPU / WebGL 2                           | GPU rendering. Currently **WebGL2** (see `09-rendering.md`) |
| bitECS                                     | Entity component system for game state                      |
| Rapier (WASM)                              | Physics and collision detection                             |
| Recast Navigation (`@recast-navigation/*`) | Navmeshes and pathfinding                                   |
| three-mesh-bvh                             | Accelerated raycasting and spatial queries                  |

## App and integration layer

- **Next.js 16** (App Router, Tailwind 4, React Compiler). Read `node_modules/next/dist/docs/` before using Next APIs; this version differs from older docs.
- **@react-three/fiber (R3F)**: declarative scene and render loop around Three.js.
- **@react-three/drei**: cameras, loaders, helpers. **@react-three/rapier**: Rapier bindings for R3F. **@react-three/postprocessing**: bloom, vignette, etc.
- **zustand**: UI-facing state only. **@use-gesture/react**: touch input.

How the core pieces are used is in `08-engine-systems.md`.
