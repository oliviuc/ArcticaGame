---
name: mobile-ui
description: Mobile layout, input and page-lifecycle requirements for Arctic Typhoon on iOS Safari and Android Chrome. Covers the 600px game column, no page scroll or zoom, safe areas, Pointer Events input, touch targets, page visibility and WebGL context loss. Use when building or changing HUD, menus or other DOM UI, CSS or layout, input and gestures, or page lifecycle handling.
---

# Mobile UI

- Primary targets: **iOS Safari and Android Chrome**. Desktop uses the same column.
- The game column is full width, capped at **600px**, `100dvh`, centered (`.game-shell`). Design at ~390×844; check 320px wide. Respect safe areas.
- **The page never scrolls or zooms.** Keep the global gesture lock in `globals.css`. Scrollable panels opt in locally.
- One input layer on **Pointer Events**, so touch and mouse share code. Touch is the design target.
- Touch targets ≥ 48px, thumb-reachable, no hover-only actions.
- **One finger at a time** (rule `05-controls.md`): drag to move; any other tap happens only while standing still. Never two simultaneous touches.
- When the page is hidden: pause the simulation and stop rendering. Handle WebGL context loss.
- Don't assume desktop GPU memory; stay within the texture budget (`docs/PERFORMANCE.md`).
