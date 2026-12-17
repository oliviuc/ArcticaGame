---
name: performance
description: Rendering and performance practices for Arctic Typhoon (60 FPS on mid-range phones). Covers R3F component patterns, model and texture loading, instancing, draw calls, lights, shadows, post-processing tiers, disposal, and hot-path optimisation in useFrame and simulation steps. Use when writing or changing render/ components, materials or effects, anything that runs per frame, or when profiling and optimising.
---

# Rendering and performance

Targets, quality tiers, budgets, what costs what and the rules that keep it fast: `docs/PERFORMANCE.md`. Aim for an **even 60 FPS on mid-range phones** with a 30 FPS low tier.

## Measure

- Run **`npm run perf`** (needs `npm run dev`) before and after changing rendering, materials, lighting, the frame loop or per-frame code. It fails when a budget is exceeded and prints draw calls, triangles, script, graphics and allocation per frame for five scenes, plus how evenly walking scrolls. Record significant results in `docs/PERFORMANCE.md`.
- `?perf` in the address shows the frame rate, late frames and quality tier on any device and build. Judge speed on a production build, never on the dev server.
- A budget is raised only with a measurement, noted in the doc.

## Frame loop

- The game has one `requestAnimationFrame` loop (`root/scene/FrameDriver.tsx`) and a frame governor that paces frames (never much above 60 a second) and picks the quality tier. Don't add another loop, don't turn the canvas's own loop back on, and don't add drei's `PerformanceMonitor`.
- Per-frame work goes in `useFrame` and uses its `delta` or the canvas clock's `elapsedTime`, not `performance.now()` or `Date.now()`: those make motion uneven and keep running while paused.

## Rendering

- WebGL 2 renderer. Switching to WebGPU is a major migration that needs approval; prefer built-in materials over raw GLSL so it stays possible.
- Rendering components only present. Continuous updates use `useFrame` + refs, never React state.
- Models are compressed **GLB**, textures **KTX2** (sourcing and pipeline: `assets` skill). Load async and on demand; reuse loaded assets, materials and geometries.
- Instance repeated objects. Keep draw calls, lights and shadow casters low: everything that casts a shadow inside the shadow box is drawn twice. Post-processing is per quality tier.
- A material is used by one kind of mesh (plain, instanced or skinned): `instancedMaterial`, `SHADOW_MATERIALS`.
- Big surfaces stay opaque while they look solid (blending skips early depth rejection), and a transparent double-sided material sets `forceSinglePass`.
- To show or hide pieces of merged scenery, use `MergedProps`' `shown` instead of merging again.
- Full-screen CSS effects over the canvas (`backdrop-filter`, filters, blend modes) are `visibility: hidden` while not shown.
- Dispose of anything created imperatively, and clean up listeners.

## Hot paths (useFrame and simulation steps)

- No allocations: reuse vectors, matrices and arrays.
- Look up by id (`Map`/`Record`), keep indexes, and avoid O(n²); use a spatial grid when counts justify it.
- Update distant entities less often; recompute paths only when needed.
- Pooling and other optimizations only after profiling. Measure before and after.
