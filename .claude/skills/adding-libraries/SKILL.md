---
name: adding-libraries
description: How to choose, install and wire in a library for Arctic Typhoon. Use when a feature needs something the stack doesn't cover (physics, pathfinding, particles, tweening, …), before adding any npm dependency, or before wiring in an approved engine library (bitECS, Rapier, Recast Navigation, three-mesh-bvh).
---

# Adding libraries

## When a feature needs something we don't have

1. Check the stack, drei and three examples first.
2. Otherwise pick a maintained, typed, mobile-friendly library and **install it as part of the task**.
3. Tell the user what was added and why, and add it to `.claude/rules/01-stack.md`.

Guardrails: nothing installed "just in case"; one library per job; check bundle size and lazy-load heavy ones. Adding a library for a new need is fine; replacing or removing a stack library needs approval.

## Engine libraries

| Library           | Use when                                      | Not for                                    |
| ----------------- | --------------------------------------------- | ------------------------------------------ |
| bitECS            | Hundreds+ similar entities updated every step | A few entities, economy state              |
| Rapier            | Real collisions/rigid bodies matter           | Grid/path movement, area checks            |
| Recast Navigation | Pathing around obstacles on free-form terrain | Grid maps (use a grid A\* library)         |
| three-mesh-bvh    | Raycasts against detailed meshes              | Picking a few objects (R3F pointer events) |

Current use is in the decision log of `docs/ARCHITECTURE.md`.

- Put each behind a small wrapper in `src/game/core/` with plain-data inputs/outputs, so simulation code doesn't import Three.js.
- Gameplay physics uses raw Rapier stepped by the game loop. `@react-three/rapier` is only for cosmetic physics.
- Build navmeshes and BVHs once at load, never per frame. WASM libraries load client-side only.
