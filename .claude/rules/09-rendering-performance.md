# Rendering and performance

Targets, quality tiers and budgets: `docs/PERFORMANCE.md`. Aim for **60 FPS on mid-range phones** with a 30 FPS low tier.

## Rendering

- WebGL 2 renderer. Switching to WebGPU is a major migration that needs approval; prefer built-in materials over raw GLSL so it stays possible.
- Rendering components only present. Continuous updates use `useFrame` + refs, never React state.
- Models are compressed **GLB**, textures **KTX2**. Load async and on demand; reuse loaded assets, materials and geometries.
- Instance repeated objects. Keep draw calls, lights and shadow casters low. Post-processing is per quality tier.
- Dispose of anything created imperatively, and clean up listeners.
- Third-party assets get a licence note in `public/ASSETS.md`.

## Hot paths (useFrame and simulation steps)

- No allocations: reuse vectors, matrices and arrays.
- Look up by id (`Map`/`Record`), keep indexes, and avoid O(n²); use a spatial grid when counts justify it.
- Update distant entities less often; recompute paths only when needed.
- Pooling and other optimizations only after profiling. Measure before and after.
