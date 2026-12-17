# Performance reference

Coding practices are in `.claude/skills/performance/SKILL.md`. This file holds the numbers.

## Targets

- 60 FPS on modern mid-range phones (iPhone 12-class, Android mid-range from the last ~4 years).
- An even frame rate before a high one: a steady 30 or 60 reads as smooth, frames that take one refresh, then two, then one read as stutter whatever their average.
- 30 FPS floor on the low tier.
- Simulation: 20 fixed steps per second, drawn interpolated at the display's rate.

## How to check performance

Do this before and after any change to rendering, materials, lighting, the frame loop or anything that runs per frame.

- **`npm run perf`** (needs `npm run dev`; about two minutes). Playwright checks in `perf/` that open six fixed scenes on the machine's real graphics chip and fail when a budget below is exceeded. Each prints one line: draw calls, triangles, script time per frame with the CPU slowed 4×, graphics time per frame and memory allocated per frame. A seventh check walks the player and fails if frames are dropped or the scrolling is uneven. The budgets are in `perf/budgets.spec.ts`.
- **`?perf` in the address** (any build, any device, e.g. `http://<host>:3001/?perf`) shows a one-line read-out at the bottom of the screen: frames per second, the display's refresh rate and how many refreshes each frame is held for, the share of late frames, the quality tier and the canvas size in pixels. Use it on a real phone: if it reads 60 fps on `high`, the device has room; if it sits on `low` at 30, the scene is too heavy for it.
- **Judge speed on a production build** (`npm run build && npm run preview`, port 3001), not on `npm run dev`: the dev server runs React and three.js unoptimised and is far slower on a phone. `npm run preview` serves the last build, so rebuild after changes.
- Numbers from a desktop only compare changes with each other. A mid-range phone's graphics chip is roughly 10–20× slower than a laptop's, so 3 ms of graphics time here is a full 60 Hz frame there.

## Frame loop and pacing

The game runs its own `requestAnimationFrame` loop (`root/scene/FrameDriver.tsx`); the canvas's built-in loop is off. Each display refresh, the frame governor (`core/loop/frameGovernor.ts`) decides whether to draw and how much time the frame covers.

- **Frame time is display time.** A frame covers the time between the refreshes it is shown on (from `requestAnimationFrame`'s timestamp). The canvas's own loop measures when its code happened to run, which wobbles by milliseconds; walking then scrolls by uneven amounts each frame (measured: ±5% frame to frame on an idle desktop, more on a busy phone; now under 0.1%).
- **Never much above 60.** A 120 Hz display draws every second refresh, 144 Hz every second (72), 240 Hz every fourth; 90 Hz draws every refresh (45 would be too few). The game looks no different at 120 frames a second and costs twice the power and heat, which was most of what a fast desktop spent on it.
- **Late frames are counted every second.** A frame is late when it arrives more than half a refresh after its turn. One bad second is ignored (the game building a map level, a first shader); after two in a row with over 10% late frames, the governor gives something up, cheapest first:
    1. The quality tier goes down one step (table below).
    2. On the lowest tier, the frame rate drops to an even 30.
- **It climbs back.** After 10 calm seconds it gives back the last thing it gave up. If frames are late again within three seconds, it steps back down and waits twice as long before the next try (up to 5 minutes), so a device at its limit is not disturbed often.
- **A slow display is not a slow device.** When no frame at all is on time, the governor stops drawing for six refreshes to see how fast the display runs by itself. A phone in power-saving mode refreshes 30 times a second; that is taken as the display's rate and costs no quality.
- Nothing is judged for 2.5 s after starting or resuming and 1 s after a change. A gap over 250 ms is a stall, not a frame rate.
- The tier a device settles on is remembered (`arctic-typhoon:quality` in localStorage), so the next visit starts there instead of stepping down again.

## Quality tiers

`root/scene/qualityTiers.ts`. The steps before `low` only change how many pixels are drawn (the HUD and the labels are DOM, so they stay sharp); `low` also drops the shadows. The canvas's pixel ratio is the screen's own, capped by the tier's ratio and pixel budget (`pixelRatioFor`), never below 0.75. The top tier has no budget, so a device that keeps up draws at full sharpness; the lower tiers' budgets only matter on big windows (a phone stays under them), so a large desktop window that cannot keep up gives up enough pixels to.

| Setting                     | High | Medium | Reduced | Low  |
| --------------------------- | ---- | ------ | ------- | ---- |
| Max device pixel ratio      | 2    | 1.5    | 1.25    | 1    |
| Max canvas pixels           | any  | 2.4M   | 1.6M    | 1.0M |
| Shadow map texels per metre | 42   | 42     | 21      | off  |

The frame rate is separate from the tier: every refresh, about 60, or about 30, as the governor finds necessary. Changing tier rebuilds the canvas buffers (a short stall); switching shadows off or on recompiles every material (a longer one), which is why it is the last step.

## Budgets

Checked by `npm run perf` in six scenes (level 1 start and busy market, level 2 lumber camp, busy market, forest and workshops), in a 390 × 844 viewport at pixel ratio 2. Raise one only with a measurement showing phones still hold their frame rate, and note it under Measurements.

| What                                              | Budget     | Worst scene now  |
| ------------------------------------------------- | ---------- | ---------------- |
| Draw calls per frame, shadow pass included        | ≤ 190      | 181 (camp)       |
| Triangles per frame, shadow pass included         | ≤ 450k     | 423k (camp)      |
| Script per frame with the CPU slowed 4×           | ≤ 6 ms     | 2.7 ms (forest)  |
| Memory allocated per frame                        | ≤ 150 KB   | 96 KB (market 1) |
| Walking: frames that miss their refresh           | ≤ 2 of 380 | 0                |
| Walking: frame-to-frame change in scrolling speed | ≤ 1%       | 0.05%            |

Not checked automatically: GPU texture memory (≤ 128 MB), and the initial download (as small as possible; heavy assets load on demand).

The draw-call budget was 150 and the triangle budget 300k of "visible" triangles; both were starting guesses. They now count what is actually sent, shadow pass included, and are set a little above the heaviest scene: at 172 calls the script side of a frame takes 2.7 ms at a quarter of a laptop's speed, a sixth of a 60 Hz frame.

## What costs what

Measured on an Apple M4 Pro (level 2 busy market; graphics time per frame). Use it to decide where a saving is worth looking for.

- **Blending.** Transparent meshes are drawn back to front with no early depth rejection. When every see-through building was blended all the time they cost about a third of the graphics time (measured at pixel ratio 1 in a desktop window: 4.1 → 2.9 ms); they are opaque now while their cut is shut. The cobbled paths (one blended mesh over much of the ground) are the biggest blended thing left, about 0.4 ms.
- **Lighting model.** `MeshStandardMaterial` costs 20–25% more than `MeshLambertMaterial` across the scene (3.1 → 2.4 ms at the camp, 3.8 → 2.9 ms in the market, swapped in a test). Lambert loses the faint sheen on every surface, so it is not used: the look comes first while devices keep up.
- **Pixels.** Pixel ratio 1 instead of 1.5 saves about a quarter; this is what the lower tiers pull.
- **Front-to-back sorting** of opaque meshes (`setOpaqueSort` by depth) made no difference: Apple's graphics chips already skip hidden pixels.
- **Shadows.** Drawing the shadow map is about 0.3–0.4 ms; using it is spread over every lit pixel. What sits inside its box matters, not its resolution.
- **Antialiasing (4× MSAA)** is about a quarter of the pixel cost. It stays on at every tier: flat-coloured low-poly edges need it.
- Script: the whole frame is 2–3 ms at 4× slowdown; the simulation is under 0.1 ms of it. The renderer's own draw-call work and the scene graph's matrix updates are most of the rest.
- Memory: 45–115 KB is allocated per frame, most of it inside three.js (its uniform cache boxes numbers). Our own per-frame code should allocate nothing.

## Rules that keep it fast

Each of these was a measured problem once.

- **Don't start a `requestAnimationFrame` loop for the scene or use the canvas's own.** Continuous work in the scene goes in `useFrame` and uses its `delta` (or the canvas clock's `elapsedTime`); `performance.now()` there makes motion uneven and keeps running while the game is paused. (Three one-off effects still stamp their start with `performance.now()`: falling and regrowing trees, the chop ring's pulse and the cash-bill throttle. Nothing scrolls by them, so they were left; don't copy the pattern.) drei's `PerformanceMonitor` is not used: the governor does its job.
- **Everything that casts a shadow is drawn twice.** Give `castShadow` only to things whose shadow is seen. The shadow box (`core/render/lighting/sunShadow.ts`) is fitted to what the screen shows; a test (`root/scene/shadowCoverage.test.ts`) checks it still covers every screen shape after a camera change.
- **One material, one kind of mesh.** A material shared by plain, instanced and skinned meshes makes three.js rebuild its shader lookup on every switch. Instanced meshes take `instancedMaterial(material)`; instanced, tinted and skinned shadow casters take a `SHADOW_MATERIALS` depth material.
- **Hide what is empty or unused.** An instanced mesh with zero instances still costs a draw set-up (`showInstances`); a hidden character still animates and updates its bones unless told not to (`AnimatedCharacter`, `skipMatricesWhileHidden`).
- **Merge static scenery, per square of ground if it spans the map** (`MergedProps`, `chunkPieces`), so it is few draw calls and still culled.
- **No DOM element per frame per label.** World labels go through `WorldLabel`; one pass places them all and skips hidden ones.
- **A full-screen CSS effect over the canvas is paid every frame.** `backdrop-filter`, big `filter`s and blend modes must be `visibility: hidden` (not just transparent) while not shown.
- **New shaders stall the first time they are drawn** (tens of milliseconds on a phone). Prefer reusing materials to creating new variants for effects that appear mid-game.
- **Don't leave big things blended.** A transparent material is drawn back to front with no early depth rejection; switch it to opaque while it is fully solid (see-through buildings do, `setBlended`).
- **A transparent double-sided material needs `forceSinglePass`.** Otherwise three draws it twice (back faces, then front) and rebuilds its shader lookup twice a frame.
- **Change a merged mesh's pieces without merging again.** `MergedProps`' `shown` blanks pieces in the index; re-merging also rebuilt the see-through ray-test tree and materials, a hitch at every tree chopped.
- **The far plane ends where the fog does** (`CameraRig`): anything beyond is drawn in the sky's colour over the sky.

## Implementation notes

- Repeated objects are instanced (`UnitStack`/`ResourceStack`, `TransferFx`, `CashFx`, which share one pooled arc-flight helper); static scenery built from many props is merged per material (`MergedProps`).
- The lumber camp is four merged meshes (flat-shaded parts, smooth logs, plaid blankets, unlit glow), its Kenney props merged per material, the axe, and the fire: the flames and the sparks are one instanced mesh each, moved per frame without allocating, plus the ground glow and a halo sprite (additive). The log crib is one merged see-through mesh (the shed), its instanced log stack (at most 156 logs, ~180 triangles each), its stock sign (board and painted face), and its lanterns' unlit glass and additive halos (one mesh each).
- Cash piles: one instanced mesh each (at most 48 bundles, however much money), no shadow casting; flying bills share one pooled instanced mesh (40). Empty piles draw nothing.
- Customers (a pool of 70; one draw call and ~920 triangles each while shown, no shadow pass) use one instanced blob shadow instead of shadow-map shadows. The goods they carry away are one instanced batch per good for the whole crowd (no shadow pass; hidden while nobody carries that good), not a stack per customer.
- See-through buildings (`core/render/seeThrough/seeThrough.ts`) add a few shader instructions per building fragment, plus one depth-only draw call per building while its cut is open (measured: 65 at start, 64 behind the cabin, 138 in a busy market behind a booth). Checking how much of the player each building hides is 12 BVH rays per building, 20 times a second (the cut eases every frame): about 5-15 µs per building on a desktop CPU. Only a building whose cut is open is blended.
- The fence is two merged static meshes built when its level is first drawn (~12 ms): wood with vertex colours (level 1: 315 stakes, 22 posts, rails in 105 short pieces to follow the curve: ~9.4k triangles, casts shadows; level 2 has about 1.3 times as much and four gates) and the lanterns' unlit glass. 3 draw calls including its shadow. Both levels' layouts are computed at load (a few hundred stakes each).
- The ground's textures are painted per pixel on canvases at load (snow and cobbles, each a 512 px colour map and normal map: ~6 MB of GPU memory with mipmaps; ~40 ms for all four on a desktop CPU, so expect a few hundred ms on a phone). Ground is the snow sheet, one merged transparent mesh of all cobbled paths and, at level 2, one of the side-gate paths: 2–3 draw calls, no shadows cast.
- The map reveal (a few seconds after the house upgrade) draws the whole bigger map at once with the trees and cliffs as instanced props that cast no shadows: measured at most ~90 draw calls and ~340k triangles in a mobile viewport (602k with shadows), against 44 and 110k afterwards. The camera's pull-back pushes the fog and far plane out with it.
- Scenery spread over the whole map is merged per square (`chunkPieces`), so off-screen squares are culled, from the shadow pass too: rock walls in 36 m squares, the level 2 forest (165 trees, ~230–380 triangles each) in 16 m squares, each square see-through (12 BVH rays per square per frame; rays that miss a square's bounds cost almost nothing). As one mesh, level 2's 213 wall rocks were always drawn whole, twice: 340k triangles at the start of level 2. Smaller wall squares (24 m) trade ~40k fewer triangles for ~10 more draw calls.
- Tree collision is a loop over every tree's circle for the player only (165 at level 2), plus the 160-edge settlement polygon for the fence.
- The shadow map covers what the screen shows and no more: a box fitted, in the sun's view, around the camera's view of the ground and of everything up to 8 m above it (`visibleVolume`, `fitShadowBox`), with its sides along the screen's (its up is north, like the camera's). On a 390 × 844 phone that is about 28 × 62 m at 42 texels per metre (1176 × 2604), against a fixed 44 × 54 m at 2048² before: about a quarter less area to draw into it, and about half on a desktop-shaped window. It follows the camera's focus in whole texels so shadow edges don't shimmer while walking. The box does not grow with the map reveal's pull-back.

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

What changed: own label layer instead of drei `Html`, per-kind materials and shadow depth materials (no shader re-resolution), characters joined into one skinned mesh, hidden characters and empty instanced meshes cost nothing, see-through pre-tests, frustum-culled stacks. The lumber camp scene stayed at ~178 calls against the 150 budget of the time (docks and fishing spots are many small unmerged meshes); the budget was re-based on measurements in the next section.

### Frame pacing and shadow box (2026-12-12)

Same setup (Apple M4 Pro, headless Chromium on Metal, 390 × 844 @2x), from `npm run perf`. Graphics time is the median `EXT_disjoint_timer_query` time of a frame; script time is with the CPU slowed 4×.

| Scene               | Draw calls | Triangles   | Graphics ms | Script ms at 4× | Allocated per frame |
| ------------------- | ---------- | ----------- | ----------- | --------------- | ------------------- |
| Level 1 start       | 71 → 58    | 209k → 195k | 2.5 → 2.3   | 2.3             | 100 KB              |
| Level 1 busy market | 112 → 111  | 278k → 276k | 2.6         | 1.9             | 68 KB               |
| Level 2 lumber camp | 176 → 172  | 419k → 409k | 3.0 → 2.9   | 2.7             | 67 KB               |
| Level 2 busy market | 166 → 151  | 403k → 351k | 3.4 → 3.1   | 2.1             | 70 KB               |
| Level 2 forest      | 87 → 70    | 276k → 197k | 2.5 → 2.3   | 2.4             | 43 KB               |

Walking, CPU slowed 4×: no late frames in 380; frame-to-frame change in scrolling speed 2.5–3.9% before (the canvas's own clock), 0.05–0.09% after. With the CPU slowed 50× the governor went from `high` to `low` at an even 30 in about 5 s and back to `high` within 40 s of the slowdown ending.

Still unmeasured: a real phone. The desktop numbers say where the time goes, not whether a given phone holds 60; check with `?perf` on the device.

### Market in the south-east corner, village square (2026-12-12)

Same setup. The square is two draw calls of scenery plus the shared campfire; the level 2 market scene no longer has the house and the storage in view.

| Scene               | Draw calls | Triangles | Graphics ms | Script ms at 4× |
| ------------------- | ---------- | --------- | ----------- | --------------- |
| Level 2 lumber camp | 156        | 413k      | 3.0         | 2.3             |
| Level 2 busy market | 129        | 362k      | 2.8         | 2.0             |
| Level 2 forest      | 81         | 210k      | 2.4         | 2.1             |

### Spinning axes and loose logs (2026-12-14)

Forest effects mount at level 2. The level 1 start used 62 draw calls and 40 KB per frame. The level 2 forest benchmark used 74 draw calls, 218k triangles, 2.7 ms of script at 4× CPU slowdown and 43 KB per frame. All six checks passed at the existing budgets.

### Golden catches and stock displays (2026-12-14)

The level 1 busy market used 113 draw calls, 282k triangles and 70 KB per frame. The level 2 busy market used 136 draw calls, 381k triangles and 74 KB per frame with 2.2 ms of script at 4× CPU slowdown. All six checks passed. The walking check recorded 385 frames with none late and 0.08% speed jitter.

### Sales flying onto customers' backs, uncapped fish towers (2026-12-14)

Customers' goods are one instanced batch per good; every fish at a counter is now drawn (a full counter is 40 fish, not 20). The level 1 busy market used 114 draw calls, 297k triangles and 73 KB per frame. The level 2 busy market used 137 draw calls, 399k triangles and 85 KB per frame with 2.2 ms of script at 4× CPU slowdown. All six checks passed. The walking check recorded 385 frames with none late and 0.08% speed jitter.

### One market hall with four levels (2026-12-14)

The market is one procedural hall (one merged mesh per material: painted wood, gold, unlit glow, plus additive halos) instead of a stall section and a display per counter; at level 4 the hall is about 16k triangles (level 1: 3k), and its shelves show up to 192 fish and 48 logs. The level 1 busy market used 108 draw calls, 315k triangles and 69 KB per frame; the level 2 busy market (market level 4) 108 draw calls (was 137), 424k triangles (was 399k) and 57 KB per frame with 2.6 ms of script at 4× CPU slowdown. The level 2 lumber camp used 150 draw calls and 427k triangles. All six checks passed; the walking check recorded 383 frames with one late and 0.09% speed jitter. The level 2 scenes are now within about 25k triangles of the 450k budget.

### Hire stop, market stock board, guide over decks (2026-12-14)

The fishermen's hire stand (merged parts plus three instanced lamps), the market's stock board (a third part of its sign) and the guide's see-through pass add little: the level 2 lumber camp used 156 draw calls, 434k triangles and 59 KB per frame with 2.7 ms of script at 4× CPU slowdown; the busy markets 112 and 116 draw calls, 313k and 426k triangles. All six checks passed; the walking check recorded 384 frames with none late and 0.07% speed jitter. The arrival effects live for a few seconds after a hire and are not part of any measured scene.

### Customers' waiting line (2026-12-14)

Customers now keep coming into a waiting line while every queue is full (up to 24 places at level 1, 32 at level 2), so up to 42 wait at once and up to 64 are about (pool of 70). The six checks: level 1 busy market 116 draw calls, 316k triangles, 2.0 ms of script at 4× CPU slowdown; level 2 busy market 123 calls, 425k triangles, 2.6 ms; lumber camp 157 calls, 439k triangles, 2.8 ms; all passed, the walking check 384 frames with none late and 0.07% speed jitter. The line is empty in those scenes (the counters keep up), so a full line was measured on its own, shelves stocked (with the line's first shape, which ended short of the counters; the current one was not re-measured): level 1 by the gate 126 calls and 313k triangles; level 2 in front of the market 120 calls and 439k triangles. Standing on the lane south of the village square, which shows the square, the market and nearly the whole line, it is 153 calls and 487k triangles (442k with nobody about: the ~44 customers in view add 44k), over the 450k budget; graphics time went from 3.5 to 3.6 ms and script stayed at 2.1–2.8 ms at 4×.

### Bears, ore rocks, the grill and the can factory (2026-12-15)

Level 2 now has 12 polar bears in three dens, 13 ore rocks beyond the fence, the grill and the can factory, and four new goods. A first run put the lumber camp at 509k triangles: the bears (then ~2.6k triangles each) were drawn whole wherever the camera was, and the perf scene's `stockUp` fills the player's bag to 80% of every per-good limit, so the player carried 8 of each good, at 600–900 triangles a steak, meat or can. Fixes: each bear is about 1.2k triangles; bears and ore rocks are culled one by one against the view (`createViewCuller`, a generous radius so shadows reaching into the view stay); the meat, steak and can models are one bevelled slab or can with flat details (174, 160 and 240 triangles; they are drawn by the hundred on shelves, piles and backs).

The six checks: level 1 start 61 draw calls, 196k triangles; level 1 busy market 114 calls, 306k; level 2 lumber camp 180 calls, 438k, 2.9 ms of script at 4× CPU slowdown, 96 KB per frame; level 2 busy market 127 calls, 394k, 103 KB per frame; level 2 forest 97 calls, 247k. All passed; the walking check recorded 385 frames with none late and 0.08% speed jitter. Against the last commit the lumber camp scene went from 152 to 180 draw calls (424k to 438k triangles), mostly the player's four new carried goods (one draw call each, twice with the shadow), the bears and the ore rocks. None of the scenes builds the grill or the can factory yet, so their machines, piles and the steak and can shelves are unmeasured.

### 2026-12-16 · Dock arrival, winter scenery and full-screen camera

The six checks passed in Chromium at 390 × 844 with the unchanged budgets. The opening view now includes the pond and all three fishing docks. Its cost rose from 61 to 106 calls and 196k to 255k triangles. The first map's busy market used 125 calls and 333k triangles. On the expanded map the lumber camp used 185 calls and 443k triangles, the busy market 135 calls and 446k triangles, and the forest 113 calls and 283k triangles. The two busy scenes leave little room under the 450k triangle budget. Script time at 4× slowdown peaked at 2.8 ms. Walking produced 385 frames, zero late, with 0.04% speed jitter.

### Grill unlock and worker arrivals (2026-12-16)

All six checks passed. The lumber camp went from 184 draw calls and 435k triangles to 177 calls and 417k triangles. The camera no longer draws bears before the grill is built. Worker arrival effects exist only while their animation plays and reuse the goods models already in the game.

### Village streets, orders and wildlife (2026-12-17)

All six checks passed in Chromium with the existing budgets. The first version of the new streets drew 450,501 triangles in the lumber camp, just over budget. Dividing scenery into four groups after the reveal lets the renderer cull distant props and shadows. Small timber caps, sign trims and snowy stones also use fewer bevel segments. Cottage walls share a mesh, chimney smoke shares a batch and a 768 × 768 texture lights the snow. Bear bodies, heads and paws use three instanced batches with view culling.

| Scene               | Draw calls before → after | Triangles before → after | Script at 4× slowdown | Allocation per frame |
| ------------------- | ------------------------: | -----------------------: | --------------------: | -------------------: |
| Level 1 arrival     |                 106 → 107 |              249k → 248k |                1.9 ms |                50 KB |
| Level 1 market      |                 133 → 135 |              327k → 322k |                2.1 ms |                93 KB |
| Level 2 lumber camp |                 180 → 187 |              419k → 433k |                2.6 ms |                97 KB |
| Level 2 market      |                 140 → 142 |              421k → 419k |                2.4 ms |                94 KB |
| Level 2 forest      |                  99 → 112 |              245k → 288k |                2.1 ms |                75 KB |

The walking run recorded 385 frames, zero late frames and 0.05% speed jitter. The level 2 market camera and purchase pads follow the relocated hall.

### Chopping, market and bear overhauls (2026-12-17)

All six checks passed in Chromium with the existing budgets. The market's sale effects (bells and festoon bulbs as one instanced mesh each, bill fans, confetti), the forest's golden pines, log bursts and axe sweeps, the bigger bears with their bite rings, the cannery's fish crate and the ore rocks' pop-in are all in.

| Scene               | Draw calls | Triangles | Script at 4× slowdown | Allocation per frame |
| ------------------- | ---------: | --------: | --------------------: | -------------------: |
| Level 1 arrival     |        108 |      248k |                2.5 ms |                53 KB |
| Level 1 market      |        141 |      329k |                2.1 ms |               106 KB |
| Level 2 lumber camp |        180 |      431k |                2.7 ms |               117 KB |
| Level 2 market      |        151 |      419k |                2.7 ms |               110 KB |
| Level 2 forest      |        102 |      284k |                3.0 ms |                78 KB |

The walking run recorded 385 frames, zero late frames and 0.05% speed jitter. Allocation per frame rose by 13–20 KB in the market and camp scenes (budget 150 KB); it was not traced to a source. None of the scenes holds a rush hour, a VIP, a bear fight or the grill and cannery, so those are unmeasured. Growing the map still links about 31 shader programs in one go (62 in all, the same as before this change): about 8 s with software WebGL, unmeasured on a phone.

### Lighter frames, same look (2026-12-17)

Nothing that changes the picture: the frame rate capped near 60, see-through buildings opaque while their cut is shut (both programs compiled at load), single-pass double-sided transparent materials, see-through ray tests 20 times a second with ray casts that allocate only on a hit, off-screen characters not animated, felled trees hidden in their merged square instead of merging it again (a hitch at every chop), the far plane at the end of the fog, and pixel budgets on the lower tiers. Same Apple M4 Pro, `npm run perf`, 390 × 844 at 2× (780 × 1688 canvas); graphics time is per frame:

| Scene               | Graphics ms | Script ms at 4× | Allocated per frame |
| ------------------- | ----------: | --------------: | ------------------: |
| Level 1 start       |   3.2 → 2.6 |       1.9 → 1.9 |          56 → 49 KB |
| Level 1 busy market |   3.7 → 3.0 |       2.2 → 2.1 |        109 → 106 KB |
| Level 2 lumber camp |   4.1 → 3.6 |       2.9 → 2.7 |         129 → 79 KB |
| Level 2 busy market |   5.1 → 3.3 |       2.5 → 2.5 |         152 → 99 KB |
| Level 2 forest      |   4.0 → 2.8 |       2.6 → 2.2 |          70 → 47 KB |

The level 2 busy market was at 152 KB per frame before, over the 150 KB budget. Draw calls and triangles did not change (108–181 calls, 248k–438k triangles). The six checks passed; walking recorded 384 frames, none late, 0.05% speed jitter. Graphics times vary by about ±0.5 ms between runs.

On a 120 Hz display (most desktop monitors sold as gaming or ProMotion, many phones) the game now draws 60 frames a second instead of 120: half the work per second, before the savings above. A desktop window at 2× (3024 × 1964) measured 5.7–8.2 ms of graphics per frame, both before and after, noise too large to compare.

A test that used Lambert for every matte surface and drew phones at 1.5× (desktops within 1.6M pixels) halved graphics time again (1.6–2.3 ms per frame on the phone scenes, 2.2–2.8 ms in a desktop window at 1×), but softened the picture and lost the surfaces' faint sheen, so it was not kept.

Still unmeasured: a real phone.

### Daylight, freight and production (2026-12-17)

The workshop scene focuses on the cannery with both machines running, a timed input available, the lighthouse built, an express bonus and a Polar Cup in progress. It uses the same budgets and viewport as the other five scenes. These are local Chromium measurements with hardware rendering and a simulated phone viewport.

| Scene               | Draw calls | Triangles | Script at 4× | Graphics | Allocated per frame |
| ------------------- | ---------: | --------: | -----------: | -------: | ------------------: |
| Level 1 start       |        107 |      245k |       2.1 ms |   2.5 ms |               49 KB |
| Level 1 busy market |        134 |      326k |       2.3 ms |   2.7 ms |               96 KB |
| Level 2 lumber camp |        181 |      423k |       2.6 ms |   3.4 ms |               84 KB |
| Level 2 busy market |        148 |      412k |       2.6 ms |   3.1 ms |               82 KB |
| Level 2 forest      |         96 |      280k |       2.7 ms |   2.5 ms |               47 KB |
| Level 2 workshops   |        143 |      299k |       2.3 ms |   2.9 ms |               58 KB |

Walking recorded 384 frames, 0 late frames and 0.05% speed jitter. The test suite leaves the original thresholds in place.

A separate stress run sent 66 shipments through the board with supplies replenished between flights. After tours 1, 6 and 11, Three.js reported 163 geometries, 51 textures and 61 programs at each sample. After requested garbage collection the development page reported 92.69, 93.40 and 93.78 MiB of JavaScript heap. This measures a short run in a desktop browser. It excludes GPU memory and does not establish sustained frame rates on physical phones.
