---
name: gameplay-simulation
description: How the fixed-timestep simulation and gameplay systems work in Arctic Typhoon. Covers the loop, system order, timers, workers as state machines, task assignment, production and transfers, offline progress and headless simulation tests. Use when writing or changing simulation systems, workers, production or economy logic, or simulation tests.
---

# Gameplay simulation

## Loop

- One scheduler (`src/game/core/loop/`) at a fixed timestep (20 steps/s). One `useFrame` in the game root calls `runtime.frame(delta)`; rendering runs at display rate and interpolates with `clock.alpha`.
- Catch-up is capped (delta clamped, max steps per frame) so slow frames can't spiral.
- Systems run in one explicit order, registered in `src/game/root/createGame.ts`.
- Timed work stores "remaining time" in state and is processed each step.
- Simulation time is its own clock and pauses when the page is hidden. Offline progress, if wanted, is one capped calculation, not replayed steps.
- Randomness comes from the seeded RNG (`createRng` in `src/game/core/random/`).

## Systems

- Build shared mechanics once (movement, inventory, production, resource transfer). Buildings with the same mechanics differ only by data.
- Workers are explicit **state machines** (`idle | walking | working | carrying`), not boolean flags.
- Keep **task assignment** (who does what) separate from **task execution**.
- Economy transactions are atomic: validate everything, then apply all changes, or apply none and return a typed failure.
- Inventories never go negative or over capacity; all transfers go through one function.
- The simulation decides outcomes; animations only show them.

## Tests

Tests create a game, run commands, advance N steps and check state, without WebGL or React. Helpers: `advanceSeconds` and `placePlayer` in `src/game/root/simulate.ts`; `level1.playthrough.test.ts` is the full example.
