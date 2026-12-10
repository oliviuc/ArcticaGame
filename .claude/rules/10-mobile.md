# Mobile

- Primary targets: **iOS Safari and Android Chrome**. Desktop uses the same column.
- The game column is full width, capped at **600px**, `100dvh`, centered (`.game-shell`). Design at ~390×844; check 320px wide. Respect safe areas.
- **The page never scrolls or zooms.** Keep the global gesture lock in `globals.css`. Scrollable panels opt in locally.
- One input layer on **Pointer Events**, so touch and mouse share code. Touch is the design target.
- Touch targets ≥ 48px, thumb-reachable, no hover-only actions.
- When the page is hidden: pause the simulation, stop rendering, save. Handle WebGL context loss.
- Don't assume desktop GPU memory; stay within the texture budget.
