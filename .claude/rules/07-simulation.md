# Simulation loop

- **One scheduler** (`src/game/core/loop/`) drives all gameplay. No `setInterval`/`setTimeout` or per-entity loops.
- **Fixed timestep** (20 steps/s). One `useFrame` in the game root calls `advance(delta)`; rendering runs at display rate.
- **Cap catch-up** (clamp delta, max steps per frame) so slow frames can't spiral.
- Systems run in one explicit order registered in the game root.
- Timed work stores "remaining time" in state and is processed each step.
- Simulation time is its own clock and pauses when the page is hidden. Offline progress, if wanted, is one capped calculation, not replayed steps.
- No `Math.random` in the simulation; use a seeded RNG.
- Tests can create a game, run commands, advance N steps and check state, without WebGL or React.
