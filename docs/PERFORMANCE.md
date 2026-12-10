# Performance reference

Coding rules are in `.claude/rules/09-rendering-performance.md`. This file holds the numbers.

## Targets

- 60 FPS on modern mid-range phones (iPhone 12-class, Android mid-range from the last ~4 years).
- 30 FPS floor on the low tier.
- Simulation: 20 fixed steps per second.

## Quality tiers (starting values, revise with measurements)

| Setting                | High     | Medium  | Low |
| ---------------------- | -------- | ------- | --- |
| Frame cap              | 60       | 60      | 30  |
| Max device pixel ratio | 2        | 1.5     | 1   |
| Shadows                | 1024 map | 512 map | off |
| Post-processing        | on       | minimal | off |

The tier is picked at start and lowered automatically when frame rate drops (drei `PerformanceMonitor`).

## Budgets (starting values)

- Draw calls per frame: ≤ 150.
- Visible triangles: ≤ 300k.
- GPU texture memory: ≤ 128 MB.
- Initial download before first play: as small as possible; heavy assets load on demand.

## Measurements

_None yet._ Record date, device, scene and numbers when something significant is measured.
