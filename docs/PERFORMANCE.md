# Performance reference

Coding practices are in `.claude/skills/performance/SKILL.md`. This file holds the numbers.

## Targets

- 60 FPS on modern mid-range phones (iPhone 12-class, Android mid-range from the last ~4 years).
- 30 FPS floor on the low tier.
- Simulation: 20 fixed steps per second.

## Quality tiers (starting values, revise with measurements)

| Setting                | High     | Medium   | Low |
| ---------------------- | -------- | -------- | --- |
| Frame cap              | 60       | 60       | 30  |
| Max device pixel ratio | 2        | 1.5      | 1   |
| Shadows                | 2048 map | 1024 map | off |
| Post-processing        | on       | minimal  | off |

The tier is picked at start and lowered automatically when frame rate drops (drei `PerformanceMonitor`).

## Budgets (starting values)

- Draw calls per frame: ≤ 150.
- Visible triangles: ≤ 300k.
- GPU texture memory: ≤ 128 MB.
- Initial download before first play: as small as possible; heavy assets load on demand.

## Implementation notes

- Quality tiers live in `src/game/root/qualityTiers.ts`; the game starts on high and `PerformanceMonitor` steps down. The 30 FPS cap of the low tier is not implemented yet.
- Repeated objects are instanced (`UnitStack`/`ResourceStack`, `TransferFx`, `CashFx`, which share one pooled arc-flight helper); static scenery built from many props is merged per material (`MergedProps`).
- Cash piles: one instanced mesh each (at most 48 bundles, however much money), no shadow casting; flying bills share one pooled instanced mesh (40). Empty piles draw nothing.
- Customers (up to 40; draw calls with 40 not yet re-measured) use one instanced blob shadow instead of shadow-map shadows.
- See-through buildings (`core/render/seeThrough.ts`) add a few shader instructions per building fragment, plus one depth-only draw call per building while its cut is open (measured: 65 at start, 64 behind the cabin, 138 in a busy market behind a booth). Checking how much of the player each building hides is 12 BVH rays per building per frame: about 5-15 µs per building on a desktop CPU.
- The fence is two merged static meshes built once at load (~12 ms): wood with vertex colours (315 stakes, 22 posts, rails in 105 short pieces to follow the curve: ~9.4k triangles, casts shadows) and the lanterns' unlit glass (264). 3 draw calls including its shadow.
- Shadow map covers 44 × 54 m around the camera target (as seen from the sun) and follows it, snapped to whole shadow texels so edges don't shimmer while the camera moves. The area is sized for a portrait screen, which shows ~45 m up and down the map; the larger maps keep the texel density (~46 px/m) above the old 28 m / 1024 setup.

## Measurements

Record date, device, scene and numbers when something significant is measured. Draw calls include the shadow pass.

| Date       | Device / setup                                        | Scene                                                   | Draw calls | Triangles | Notes                                 |
| ---------- | ----------------------------------------------------- | ------------------------------------------------------- | ---------- | --------- | ------------------------------------- |
| 2026-12-10 | Headless Chromium, SwiftShader, 390×844 @2x (counted) | Level 1 start                                           | 142        | 200k      | Before merging static props           |
| 2026-12-10 | same                                                  | Level 1 complete, busy market (20 customers, 6 workers) | 257        | 250k      | Before                                |
| 2026-12-10 | same                                                  | Level 1 start                                           | 65         | 203k      | After merging cabin, decor, storage   |
| 2026-12-10 | same                                                  | Level 1 complete, busy market                           | 137        | 237k      | After merging + customer blob shadows |
| 2026-12-10 | same                                                  | Level 1 start                                           | 65         | 203k      | With cash piles (empty)               |
| 2026-12-10 | same                                                  | Level 1 complete, busy market, three piles with cash    | 139        | 237k      | Cash piles + flying bills             |
| 2026-12-10 | same                                                  | Level 1 start                                           | 53         | 207k      | North lake removed, pond added        |
| 2026-12-10 | same                                                  | At the pond (4 docks, floes, fish)                      | 77         | 214k      | Pond: ~12 calls incl. shadows         |
| 2026-12-10 | same                                                  | Level 1 start, rock cliff walls (forest removed)        | 49         | 163k      | Walls ~35k tris; trees removed        |
| 2026-12-11 | same                                                  | Level 1 start, with the rounded fence                   | 56         | 187k      | Fence: 3 calls, ~19k tris with shadow |

Downloads: `props.glb` 197 KB (all static props), characters ~40–66 KB each (7 files), sounds 60 KB total (11 files). Production JS: ~495 KB gzipped across all chunks (three.js is the largest, ~200 KB). No real-device FPS measurement yet.
