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

- Quality tiers live in `src/game/root/scene/qualityTiers.ts`; the game starts on high and `PerformanceMonitor` steps down. The 30 FPS cap of the low tier is not implemented yet.
- Repeated objects are instanced (`UnitStack`/`ResourceStack`, `TransferFx`, `CashFx`, which share one pooled arc-flight helper); static scenery built from many props is merged per material (`MergedProps`).
- The lumber camp is four merged meshes (flat-shaded parts, smooth logs, plaid blankets, unlit glow), its Kenney props merged per material, the axe, and the fire: the flames and the sparks are one instanced mesh each, moved per frame without allocating, plus the ground glow and a halo sprite (additive). The log crib is one merged mesh plus its instanced log stack (at most 156 logs, ~180 triangles each).
- Cash piles: one instanced mesh each (at most 48 bundles, however much money), no shadow casting; flying bills share one pooled instanced mesh (40). Empty piles draw nothing.
- Customers (up to 40; draw calls with 40 not yet re-measured) use one instanced blob shadow instead of shadow-map shadows.
- See-through buildings (`core/render/seeThrough/seeThrough.ts`) add a few shader instructions per building fragment, plus one depth-only draw call per building while its cut is open (measured: 65 at start, 64 behind the cabin, 138 in a busy market behind a booth). Checking how much of the player each building hides is 12 BVH rays per building per frame: about 5-15 µs per building on a desktop CPU.
- The fence is two merged static meshes built when its level is first drawn (~12 ms): wood with vertex colours (level 1: 315 stakes, 22 posts, rails in 105 short pieces to follow the curve: ~9.4k triangles, casts shadows; level 2 has about 1.3 times as much and four gates) and the lanterns' unlit glass. 3 draw calls including its shadow. Both levels' layouts are computed at load (a few hundred stakes each).
- The ground's textures are painted per pixel on canvases at load (snow and cobbles, each a 512 px colour map and normal map: ~6 MB of GPU memory with mipmaps; ~40 ms for all four on a desktop CPU, so expect a few hundred ms on a phone). Ground is the snow sheet, one merged transparent mesh of all cobbled paths and, at level 2, one of the side-gate paths: 2–3 draw calls, no shadows cast.
- The map reveal (a few seconds after the house upgrade) draws the whole bigger map at once with the trees and cliffs as instanced props that cast no shadows: measured at most ~90 draw calls and ~340k triangles in a mobile viewport (602k with shadows), against 44 and 110k afterwards. The camera's pull-back pushes the fog and far plane out with it.
- Scenery spread over the whole map is merged per square (`chunkPieces`), so off-screen squares are culled, from the shadow pass too: rock walls in 36 m squares, the level 2 forest (165 trees, ~230–380 triangles each) in 16 m squares, each square see-through (12 BVH rays per square per frame; rays that miss a square's bounds cost almost nothing). As one mesh, level 2's 213 wall rocks were always drawn whole, twice: 340k triangles at the start of level 2. Smaller wall squares (24 m) trade ~40k fewer triangles for ~10 more draw calls.
- Tree collision is a loop over every tree's circle for the player only (165 at level 2), plus the 160-edge settlement polygon for the fence.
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
| 2026-12-11 | same                                                  | Level 1 start, walls in 36 m squares                    | 66         | 173k      | At the pond: 94 calls, 178k           |
| 2026-12-11 | same                                                  | Level 2 start (cabin, bigger fence, forest)             | 78         | 205k      | 340k with walls as one mesh           |
| 2026-12-11 | same                                                  | Level 2 at the log crib and lumber camp, crib empty     | 110        | 274k      | Same count at the house               |
| 2026-12-11 | same                                                  | Same, crib full (156 logs shown), 3 lumberjacks resting | 118–123    | 323–332k  | Stack ~28k tris, doubled by shadows   |
| 2026-12-11 | same                                                  | Level 2, in the forest / outside the north gate         | 43–45      | 188–197k  |                                       |

Downloads: `props.glb` 197 KB (all static props), characters ~40–66 KB each (7 files), sounds 65 KB total (10 files). Production JS: ~495 KB gzipped across all chunks (three.js is the largest, ~200 KB). No real-device FPS measurement yet.

### Render-cost refactor (2026-12-12)

Headless Chromium on a real GPU (Apple M4 Pro, Metal), 390×844 @2x, CPU throttled 4×; R3F frame loop time per frame (noise between runs is about ±0.5 ms), draw calls and triangles. Before → after:

| Scene               | Loop ms       | Draw calls    | Triangles   |
| ------------------- | ------------- | ------------- | ----------- |
| Level 1 start       | 3.6 → 1.9–2.5 | 76 → 71       | 210k → 209k |
| Level 1 busy market | 5.2 → 2.8–4.1 | 137 → 111     | 279k → 276k |
| Level 2 lumber camp | 5.9 → 3.4–5.1 | 200 → 176–178 | 436k → 420k |
| Level 2 busy market | 6.3 → 3.8–5.6 | 201 → 166     | 407k → 404k |
| Level 2 forest      | 5.0 → 2.8–4.5 | 119 → 87      | 308k → 276k |

What changed: own label layer instead of drei `Html`, per-kind materials and shadow depth materials (no shader re-resolution), characters joined into one skinned mesh, hidden characters and empty instanced meshes cost nothing, see-through pre-tests, frustum-culled stacks. Still over budget: the lumber camp scene (~178 calls against 150; docks and fishing spots are many small unmerged meshes).
